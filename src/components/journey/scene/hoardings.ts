import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";
import type { JourneyStop } from "@/features/journey/journey-stops";
import { rightOf, type Road } from "./road";
import type { Terrain } from "./terrain";

const BOARD_WIDTH = 18;
const BOARD_HEIGHT = 9;
/** How far ahead of the coach a hoarding stands when the visitor reaches its stop. */
export const HOARDING_LEAD = 32;

function wrapLines(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (context.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Draws a hoarding face in the brand colours: navy board, gold trim, white type. */
export function drawHoarding(stop: JourneyStop, index: number, total: number, fontFamily: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 640;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const { width, height } = canvas;

  const background = context.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, "#0b2a5c");
  background.addColorStop(1, "#06152d");
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  const glow = context.createRadialGradient(width * 0.86, height * 0.12, 0, width * 0.86, height * 0.12, width * 0.5);
  glow.addColorStop(0, "rgba(251,191,36,0.28)");
  glow.addColorStop(1, "rgba(251,191,36,0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = "#fbbf24";
  context.lineWidth = 10;
  context.strokeRect(22, 22, width - 44, height - 44);
  context.fillStyle = "#fbbf24";
  context.fillRect(70, 78, 10, 84);

  const left = 104;
  context.textBaseline = "alphabetic";
  context.fillStyle = "#fde68a";
  context.font = `800 30px ${fontFamily}`;
  const eyebrow = `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}  ·  ${stop.eyebrow.toUpperCase()}`;
  // Letter-spacing only suits Latin text; spacing out Devanagari would split its joined letters.
  const spaced = /[\u0900-\u097F]/.test(eyebrow) ? eyebrow : eyebrow.split("").join(String.fromCharCode(8202));
  context.fillText(spaced, left, 112);

  context.fillStyle = "#ffffff";
  let titleSize = 84;
  context.font = `800 ${titleSize}px ${fontFamily}`;
  while (context.measureText(stop.title).width > width - left - 90 && titleSize > 52) {
    titleSize -= 4;
    context.font = `800 ${titleSize}px ${fontFamily}`;
  }
  context.fillText(stop.title, left, 154 + titleSize * 0.82);

  const contentTop = 154 + titleSize + 60;
  const contentWidth = width - left - 90;

  if (stop.stats) {
    // A row of big figures with a gold label under each, divided by thin gold rules.
    const column = contentWidth / stop.stats.length;
    stop.stats.forEach((stat, statIndex) => {
      const x = left + statIndex * column;
      if (statIndex > 0) {
        context.fillStyle = "rgba(251,191,36,0.35)";
        context.fillRect(x - 18, contentTop - 10, 3, 230);
      }
      context.fillStyle = "#ffffff";
      context.font = `800 132px ${fontFamily}`;
      context.fillText(String(stat.value), x, contentTop + 110);
      context.fillStyle = "#fbbf24";
      context.font = `800 27px ${fontFamily}`;
      wrapLines(context, stat.label.toUpperCase(), column - 40).forEach((part, partIndex) => context.fillText(part, x, contentTop + 165 + partIndex * 34));
    });
  } else if (stop.items) {
    // Two-by-two grid: a bold title and a short description per item.
    const column = contentWidth / 2;
    stop.items.forEach((item, itemIndex) => {
      const x = left + (itemIndex % 2) * column;
      const y = contentTop + 22 + Math.floor(itemIndex / 2) * 152;
      context.fillStyle = "#fbbf24";
      context.fillRect(x, y - 26, 6, 30);
      context.fillStyle = "#ffffff";
      context.font = `800 40px ${fontFamily}`;
      context.fillText(item.title, x + 20, y);
      context.fillStyle = "#cbd5e1";
      context.font = `600 29px ${fontFamily}`;
      wrapLines(context, item.text, column - 46).slice(0, 3).forEach((part, partIndex) => context.fillText(part, x + 20, y + 42 + partIndex * 34));
    });
  } else {
    const twoColumns = stop.lines.length > 3;
    const columnWidth = twoColumns ? (width - left - 100) / 2 : width - left - 100;
    const lineSize = twoColumns ? 38 : 40;
    context.font = `600 ${lineSize}px ${fontFamily}`;
    let y = contentTop + 18;
    stop.lines.forEach((text, lineIndex) => {
      const column = twoColumns ? Math.floor(lineIndex / Math.ceil(stop.lines.length / 2)) : 0;
      if (twoColumns && lineIndex === Math.ceil(stop.lines.length / 2)) y = contentTop + 18;
      const x = left + column * columnWidth;
      const wrapped = wrapLines(context, text, columnWidth - 50);
      context.fillStyle = "#fbbf24";
      context.beginPath();
      context.arc(x + 9, y - lineSize * 0.33, 7, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#e2e8f0";
      wrapped.forEach((part, partIndex) => context.fillText(part, x + 34, y + partIndex * lineSize * 1.2));
      y += wrapped.length * lineSize * 1.2 + 16;
    });
  }

  // Small brand signature, except where the services grid needs the full height.
  if (!stop.items && !stop.stats) {
    context.fillStyle = "#fbbf24";
    context.font = `800 26px ${fontFamily}`;
    context.textAlign = "right";
    context.fillText("SHRI SWAMI TRAVELS", width - 70, height - 62);
  }
  return canvas;
}

/** Shortest distance on the ground from point (px, pz) to the segment (ax, az)–(bx, bz). */
function segmentDistance(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

export type Hoarding = { group: Group; distance: number; face: MeshBasicMaterial; lamps: MeshBasicMaterial; center: Vector3 };

export type HoardingSet = { hoardings: Hoarding[]; update(busDistance: number): void; dispose(): void };

/**
 * One hoarding per journey stop, standing beside the road a little ahead of where the coach is
 * when the visitor reaches that stop, angled towards oncoming traffic. Each lights up as the coach approaches.
 */
export function createHoardings(options: {
  road: Road;
  terrain: Terrain;
  stops: JourneyStop[];
  stopDistance: (progress: number) => number;
  fontFamily: string;
  anisotropy: number;
}): HoardingSet {
  const { road, terrain, stops, stopDistance, fontFamily, anisotropy } = options;
  const steel = new MeshLambertMaterial({ color: 0x3b4352 });
  const frame = new MeshLambertMaterial({ color: 0x5b6573 });
  const post = new CylinderGeometry(0.22, 0.26, 1, 8);
  post.translate(0, 0.5, 0);
  const frameGeometry = new BoxGeometry(BOARD_WIDTH + 0.6, BOARD_HEIGHT + 0.6, 0.35);
  const faceGeometry = new PlaneGeometry(BOARD_WIDTH, BOARD_HEIGHT);
  const walkway = new BoxGeometry(BOARD_WIDTH + 0.4, 0.12, 0.9);
  const lampArm = new BoxGeometry(0.08, 0.08, 1.1);
  const lampHead = new BoxGeometry(0.7, 0.18, 0.3);
  const textures: CanvasTexture[] = [];
  const materials: (MeshBasicMaterial | MeshLambertMaterial)[] = [steel, frame];
  const tangent = new Vector3();
  const right = new Vector3();
  const upstream = new Vector3();

  const placed: { x: number; z: number; viewX: number; viewZ: number }[] = [];
  /** Distance from a point to the road, ignoring the stretch within 60 m of `distance` (the board's own road). */
  const clearanceFromOtherLegs = (x: number, z: number, distance: number) => {
    let nearest = Infinity;
    for (let i = 0; i < road.positions.length; i += 2) {
      if (Math.abs(i * road.step - distance) < 60) continue;
      nearest = Math.min(nearest, Math.hypot(road.positions[i].x - x, road.positions[i].z - z));
    }
    return nearest;
  };

  const hoardings = stops.map((stop, index) => {
    const isLast = index === stops.length - 1;
    // The board stands a little further along than where the coach will be at this stop.
    const wanted = Math.min(road.length - 6, stopDistance(stop.progress) + (isLast ? 10 : HOARDING_LEAD));
    // Choose the spot (up to 45 m either way, either side of the road) where the board is on a
    // straight, clear of the road's other legs, away from other boards, and not hidden behind one.
    const offset = isLast ? 15 : 14.5;
    let distance = wanted;
    let side = -1;
    let x = 0;
    let z = 0;
    let best = Infinity;
    const shifts = isLast ? [0] : Array.from({ length: 31 }, (_, step) => (step - 15) * 3);
    for (const shift of shifts) {
      const candidate = Math.min(road.length - 6, Math.max(20, wanted + shift));
      const point = road.pointAt(candidate);
      road.tangentAt(candidate, tangent);
      rightOf(tangent, right);
      const viewpoint = road.pointAt(Math.max(0, candidate - HOARDING_LEAD - 15));
      // Left (where Indian traffic drives) is preferred; the right side costs a little more.
      for (const candidateSide of [-1, 1]) {
        const cx = point.x + right.x * candidateSide * offset;
        const cz = point.z + right.z * candidateSide * offset;
        let score = Math.abs(road.turnRateAt(candidate, 18)) + Math.abs(road.turnRateAt(candidate - HOARDING_LEAD, 18));
        score += Math.abs(shift) * 0.0004 + (candidateSide === 1 ? 0.004 : 0);
        if (clearanceFromOtherLegs(cx, cz, candidate) < 17) score += 1;
        for (const other of placed) {
          if (Math.hypot(other.x - cx, other.z - cz) < 50) score += 1;
          if (segmentDistance(other.x, other.z, viewpoint.x, viewpoint.z, cx, cz) < 12) score += 0.5;
          if (segmentDistance(cx, cz, other.viewX, other.viewZ, other.x, other.z) < 12) score += 0.5;
        }
        if (score < best) {
          best = score;
          distance = candidate;
          side = candidateSide;
          x = cx;
          z = cz;
        }
      }
    }
    const roadPoint = road.pointAt(distance);
    const view = road.pointAt(Math.max(0, distance - HOARDING_LEAD - 15));
    placed.push({ x, z, viewX: view.x, viewZ: view.z });
    const ground = terrain.heightAt(x, z);
    const bottom = Math.max(roadPoint.y + 3.2, ground + 2.6);

    const group = new Group();
    group.position.set(x, 0, z);
    road.pointAt(Math.max(0, distance - 40), upstream);
    group.lookAt(upstream.x, 0, upstream.z);
    // Turn it a little further toward the road so the coach's camera sees it face on.
    group.rotateY(side * -0.18);

    for (const postX of [-BOARD_WIDTH * 0.3, BOARD_WIDTH * 0.3]) {
      const leg = new Mesh(post, steel);
      leg.position.set(postX, ground - 1, -0.55);
      leg.scale.y = bottom - ground + 1 + BOARD_HEIGHT / 2;
      group.add(leg);
    }
    const back = new Mesh(frameGeometry, frame);
    back.position.set(0, bottom + BOARD_HEIGHT / 2, -0.2);
    group.add(back);

    const texture = new CanvasTexture(drawHoarding(stop, index, stops.length, fontFamily));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    textures.push(texture);
    const face = new MeshBasicMaterial({ map: texture, color: new Color(0.3, 0.3, 0.3) });
    materials.push(face);
    const faceMesh = new Mesh(faceGeometry, face);
    faceMesh.position.set(0, bottom + BOARD_HEIGHT / 2, 0);
    group.add(faceMesh);

    const walk = new Mesh(walkway, steel);
    walk.position.set(0, bottom - 0.15, 0.35);
    group.add(walk);
    const lamps = new MeshBasicMaterial({ color: new Color(0.25, 0.22, 0.18) });
    materials.push(lamps);
    for (const lampX of [-BOARD_WIDTH / 3, 0, BOARD_WIDTH / 3]) {
      const arm = new Mesh(lampArm, steel);
      arm.position.set(lampX, bottom + BOARD_HEIGHT + 0.45, 0.4);
      const head = new Mesh(lampHead, lamps);
      head.position.set(lampX, bottom + BOARD_HEIGHT + 0.4, 0.95);
      group.add(arm, head);
    }

    const center = new Vector3(x, bottom + BOARD_HEIGHT / 2, z);
    return { group, distance, face, lamps, center };
  });

  return {
    hoardings,
    update(busDistance) {
      for (const hoarding of hoardings) {
        // Lights come on as the coach approaches and stay on once it has passed.
        const on = Math.min(1, Math.max(0, (busDistance - (hoarding.distance - 110)) / 60));
        const level = 0.32 + on * 0.68;
        hoarding.face.color.setRGB(level, level, level);
        hoarding.lamps.color.setRGB(0.25 + on * 0.75, 0.22 + on * 0.7, 0.18 + on * 0.5);
      }
    },
    dispose() {
      [post, frameGeometry, faceGeometry, walkway, lampArm, lampHead].forEach((geometry) => geometry.dispose());
      textures.forEach((texture) => texture.dispose());
      materials.forEach((material) => material.dispose());
    },
  };
}
