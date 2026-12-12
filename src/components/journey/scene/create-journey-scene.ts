import {
  ACESFilmicToneMapping,
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { JourneyStop } from "@/features/journey/journey-stops";
import { createBus } from "./bus";
import { buildEnvironment, type Quality } from "./environment";
import { createHoardings, HOARDING_LEAD } from "./hoardings";
import { createRoad, LANE_OFFSET, rightOf } from "./road";
import { createTerrain, smoothstep } from "./terrain";

export type JourneyScene = {
  /** Scroll progress from 0 to 1; the coach eases towards it. */
  setTarget(progress: number): void;
  setActive(active: boolean): void;
  /** Scroll progress at which the coach is in front of each hoarding (after boards are nudged onto straights). */
  stopProgress: number[];
  dispose(): void;
};

type Options = {
  container: HTMLElement;
  stops: JourneyStop[];
  quality: Quality;
  /** Called with the eased progress after each rendered frame. */
  onFrame?: (progress: number) => void;
  onContextLost?: () => void;
};

/** Sharpest resolution used (2× covers phones and Retina screens without overloading the GPU). */
const MAX_PIXEL_RATIO = 2;
/** Lowest resolution a slow device is stepped down to (never blurrier than the original 1.25×). */
const MIN_PIXEL_RATIO = 1.25;
/**
 * Average frame time above which the resolution is lowered (below about 20 frames a second).
 * Phones deliver frames at 30 a second in Low Power Mode and while the page is scrolling, even
 * when drawing is quick, so 30 a second must not count as slow or phones end up blurry.
 */
const SLOW_FRAME_SECONDS = 1 / 20;
/** Average frame time below which a lowered resolution is raised again (about 50 frames a second). */
const FAST_FRAME_SECONDS = 1 / 50;
/** Frames measured per check. */
const TIMED_FRAMES = 60;
/** Frames ignored after the coach starts moving: loading and the first scroll are always slow. */
const WARM_UP_FRAMES = 45;

function shadowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(32, 128, 4, 32, 128, 120);
    gradient.addColorStop(0, "rgba(0,0,0,0.55)");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 256);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createJourneyScene({ container, stops, quality, onFrame, onContextLost }: Options): JourneyScene {
  const fontFamily = getComputedStyle(container).fontFamily || "system-ui, sans-serif";
  // Phones have 2–3× screens: drawing at a lower resolution than that and stretching it makes the
  // coach, trees and hoarding text look blurry, so every device starts at up to 2× with smoothed
  // edges. If the device then cannot keep up, adjustResolution() steps it down.
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const bestPixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  const lowestPixelRatio = Math.min(bestPixelRatio, MIN_PIXEL_RATIO);
  let pixelRatio = bestPixelRatio;
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.domElement.style.setProperty("display", "block");
  renderer.domElement.style.setProperty("width", "100%");
  renderer.domElement.style.setProperty("height", "100%");
  container.appendChild(renderer.domElement);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new Scene();
  const camera = new PerspectiveCamera(48, 1, 0.5, 2600);
  const road = createRoad(1);
  const terrain = createTerrain(road);
  const travel = road.length - 26;
  const stopDistance = (progress: number) => progress * travel;
  const hoardings = createHoardings({ road, terrain, stops, stopDistance, fontFamily, anisotropy });
  const environment = buildEnvironment(scene, road, terrain, quality, anisotropy, hoardings.hoardings.map((hoarding) => hoarding.center));
  hoardings.hoardings.forEach((hoarding) => scene.add(hoarding.group));

  const bus = createBus(fontFamily, anisotropy);
  const shadowMap = shadowTexture();
  const shadowGeometry = new PlaneGeometry(3.6, 13.5);
  const shadowMaterial = new MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false });
  const shadow = new Mesh(shadowGeometry, shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.05;
  bus.group.add(shadow);
  scene.add(bus.group);
  const sky = scene.children.find((child) => child.renderOrder === -1);

  // Working vectors, reused every frame.
  const busPoint = new Vector3();
  const tangent = new Vector3();
  const right = new Vector3();
  const ahead = new Vector3();
  const behind = new Vector3();
  const heading = new Vector3();
  const cameraPosition = new Vector3();
  const lookTarget = new Vector3();
  const blendPosition = new Vector3();
  const blendLook = new Vector3();
  const up = new Vector3(0, 1, 0);
  const finalBoard = hoardings.hoardings[hoardings.hoardings.length - 1];

  function place(progress: number) {
    const distance = progress * travel;

    // Coach: on the left lane, nose along the road's direction (including the climb), wheels rolling.
    road.pointAt(distance, busPoint);
    road.tangentAt(distance, tangent);
    rightOf(tangent, right);
    busPoint.addScaledVector(right, -LANE_OFFSET);
    bus.group.position.copy(busPoint);
    bus.group.lookAt(busPoint.x + tangent.x, busPoint.y + tangent.y, busPoint.z + tangent.z);
    const turn = road.turnRateAt(distance, 6);
    bus.body.rotation.z = Math.max(-0.045, Math.min(0.045, turn * 0.8));
    for (const wheel of bus.wheels) wheel.rotation.x = distance / bus.wheelRadius;

    // Camera: chase position from a smoothed heading, so it swings round hairpins instead of snapping.
    road.pointAt(distance + 16, ahead);
    road.pointAt(Math.max(0, distance - 16), behind);
    heading.subVectors(ahead, behind).setY(0).normalize();
    const bend = Math.abs(road.turnRateAt(distance, 12));
    const back = (24 + bend * 70) * framing;
    const height = (8.5 + bend * 80) * framing;
    cameraPosition.copy(busPoint).addScaledVector(heading, -back).addScaledVector(up, height);
    lookTarget.copy(busPoint).addScaledVector(heading, lookAhead).addScaledVector(up, 1.2);

    // As the coach reaches a hoarding, the camera drops in closer and turns to read it face on.
    for (const hoarding of hoardings.hoardings) {
      const weight = Math.exp(-(((distance - (hoarding.distance - HOARDING_LEAD)) / 26) ** 2));
      if (weight > 0.001 && hoarding !== finalBoard) {
        blendPosition.copy(busPoint).addScaledVector(heading, -15 * framing).addScaledVector(up, 5.5 * framing);
        cameraPosition.lerp(blendPosition, weight * 0.65);
        lookTarget.lerp(hoarding.center, weight * hoardingTurn);
      }
    }

    // Opening: a high aerial shot of the valley that settles in behind the coach.
    const intro = 1 - smoothstep(0, 0.075, progress);
    if (intro > 0) {
      blendPosition.copy(busPoint).addScaledVector(heading, -60).addScaledVector(up, 42);
      blendLook.copy(busPoint).addScaledVector(heading, 70).addScaledVector(up, 4);
      cameraPosition.lerp(blendPosition, intro);
      lookTarget.lerp(blendLook, intro);
    }

    // Arrival: the camera cranes up to show the final hoarding with the valley behind.
    const outro = smoothstep(0.84, 1, progress);
    if (outro > 0) {
      rightOf(heading, right);
      blendPosition.copy(busPoint).addScaledVector(heading, -26 * framing).addScaledVector(up, 13 * framing).addScaledVector(right, 9);
      blendLook.copy(busPoint).lerp(finalBoard.center, 0.6);
      cameraPosition.lerp(blendPosition, outro);
      lookTarget.lerp(blendLook, outro);
    }

    camera.position.copy(cameraPosition);
    camera.lookAt(lookTarget);
    sky?.position.copy(camera.position);
    hoardings.update(distance);
  }

  function resize() {
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    camera.aspect = width / height;
    // Portrait screens get a wider lens so the road and hoardings still fit.
    camera.fov = camera.aspect < 1 ? 64 : camera.aspect < 1.4 ? 55 : 48;
    // Narrow screens see less to the sides. Phones (portrait) keep the camera close so the coach
    // and hoarding text stay big, and turn further towards each hoarding so it is not cut off.
    framing = camera.aspect < 0.8 ? 1.1 : camera.aspect < 1.4 ? 1.2 : 1;
    hoardingTurn = camera.aspect < 0.8 ? 0.72 : 0.62;
    // Aiming less far ahead lifts the coach above the caption card at the bottom of a phone screen.
    lookAhead = camera.aspect < 0.8 ? 7 : 18;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    showDebug();
    needsRender = true;
    kick();
  }

  let framing = 1;
  /** How far the camera turns from the road to a hoarding as the coach passes it (0 to 1). */
  let hoardingTurn = 0.62;
  /** How far ahead of the coach the camera aims, in metres. */
  let lookAhead = 18;
  let target = 0;
  let shown = 0;
  let active = true;
  let frame = 0;
  let last = 0;
  let needsRender = true;

  // Add ?debug3d to the page address to see the drawing sharpness on screen (for checking phones).
  const debug = new URLSearchParams(window.location.search).has("debug3d") ? document.createElement("div") : null;
  if (debug) {
    // Set one property at a time: the site's Content Security Policy blocks inline style text.
    Object.assign(debug.style, {
      position: "absolute", left: "8px", top: "80px", zIndex: "5", padding: "4px 8px", borderRadius: "6px",
      background: "rgba(0,0,0,.7)", color: "#fde68a", font: "12px/1.4 monospace", pointerEvents: "none",
    });
    container.appendChild(debug);
  }
  function showDebug(average?: number) {
    if (!debug) return;
    const size = renderer.getDrawingBufferSize(new Vector2());
    debug.textContent = `screen ${window.devicePixelRatio}x · drawing ${pixelRatio}x · ${size.x}×${size.y}px`
      + (average ? ` · ${Math.round(1 / average)} fps` : "") + ` · ${quality}`;
  }

  // Frame timing while the coach is moving, used to adapt the resolution to the device.
  let warmUp = WARM_UP_FRAMES;
  let timedFrames = 0;
  let timedSeconds = 0;
  let slowChecks = 0;

  /**
   * Lowers the resolution only after two slow checks in a row (one slow moment, such as a
   * hoarding being drawn, is not enough), and raises it again when the device keeps up.
   */
  function adjustResolution(seconds: number) {
    if (warmUp > 0) {
      warmUp -= 1;
      return;
    }
    timedFrames += 1;
    timedSeconds += seconds;
    if (timedFrames < TIMED_FRAMES) return;
    const average = timedSeconds / timedFrames;
    timedFrames = 0;
    timedSeconds = 0;
    let next = pixelRatio;
    if (average > SLOW_FRAME_SECONDS) {
      slowChecks += 1;
      if (slowChecks >= 2) {
        slowChecks = 0;
        next = Math.max(lowestPixelRatio, pixelRatio - 0.25);
      }
    } else {
      slowChecks = 0;
      if (average < FAST_FRAME_SECONDS) next = Math.min(bestPixelRatio, pixelRatio + 0.25);
    }
    showDebug(average);
    if (next === pixelRatio) return;
    pixelRatio = next;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(container.clientWidth || 1, container.clientHeight || 1, false);
  }

  function tick(now: number) {
    frame = 0;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    if (last) adjustResolution(dt);
    last = now;
    const previous = shown;
    shown += (target - shown) * (1 - Math.exp(-dt * 4.2));
    if (Math.abs(target - shown) < 0.00004) shown = target;
    if (shown !== previous || needsRender) {
      needsRender = false;
      place(shown);
      renderer.render(scene, camera);
      onFrame?.(shown);
    }
    // Stop the loop once the coach has caught up, so an idle page uses no GPU.
    if (active && shown !== target) frame = requestAnimationFrame(tick);
    else last = 0;
  }

  function kick() {
    if (active && !frame) frame = requestAnimationFrame(tick);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  const lost = (event: Event) => {
    event.preventDefault();
    onContextLost?.();
  };
  renderer.domElement.addEventListener("webglcontextlost", lost);
  resize();

  return {
    stopProgress: hoardings.hoardings.map((hoarding, index) =>
      index === hoardings.hoardings.length - 1 ? stops[index].progress : Math.min(1, Math.max(0, (hoarding.distance - HOARDING_LEAD) / travel))),
    setTarget(progress) {
      target = Math.min(1, Math.max(0, progress));
      kick();
    },
    setActive(next) {
      active = next;
      if (next) {
        needsRender = true;
        kick();
      } else if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
        last = 0;
      }
    },
    dispose() {
      active = false;
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      debug?.remove();
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      environment.dispose();
      hoardings.dispose();
      bus.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
      shadowMap.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
