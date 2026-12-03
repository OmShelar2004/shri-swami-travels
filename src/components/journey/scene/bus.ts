import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  PlaneGeometry,
  Shape,
  SRGBColorSpace,
} from "three";

export const BRAND = { navy: 0x08214a, deepNavy: 0x06152d, gold: 0xfbbf24, white: 0xf8fafc };

const LENGTH = 12;
const WIDTH = 2.5;
const WHEEL_RADIUS = 0.52;
const AXLES = [2.7, 9.3]; // distance from the rear, in metres

/** Side profile of the coach (x = forward from the rear, y = up), with wheel arches cut in. */
function bodyProfile() {
  const shape = new Shape();
  const floor = 0.42;
  const arch = 0.66;
  shape.moveTo(0.2, floor);
  for (const axle of AXLES) {
    shape.lineTo(axle - arch, floor);
    shape.absarc(axle, floor, arch, Math.PI, 0, true);
  }
  shape.lineTo(LENGTH - 0.25, floor);
  shape.quadraticCurveTo(LENGTH + 0.02, floor, LENGTH + 0.02, floor + 0.3);
  shape.lineTo(LENGTH + 0.02, 1.45);
  shape.lineTo(LENGTH - 0.28, 3.05);
  shape.quadraticCurveTo(LENGTH - 0.42, 3.38, LENGTH - 0.9, 3.38);
  shape.lineTo(0.35, 3.38);
  shape.quadraticCurveTo(0, 3.38, 0, 3.0);
  shape.lineTo(0, floor + 0.25);
  shape.quadraticCurveTo(0, floor, 0.2, floor);
  return shape;
}

/** Navy lower skirt, following the same wheel arches as the body. */
function skirtProfile() {
  const shape = new Shape();
  const floor = 0.42;
  const arch = 0.66;
  shape.moveTo(0.05, floor + 0.1);
  for (const axle of AXLES) {
    shape.lineTo(axle - arch, floor);
    shape.absarc(axle, floor, arch, Math.PI, 0, true);
  }
  shape.lineTo(LENGTH - 0.02, floor + 0.1);
  shape.lineTo(LENGTH - 0.02, 1.12);
  shape.lineTo(0.05, 1.12);
  shape.closePath();
  return shape;
}

function band(fromX: number, toX: number, bottom: number, top: number) {
  const shape = new Shape();
  shape.moveTo(fromX, bottom);
  shape.lineTo(toX, bottom);
  shape.lineTo(toX, top);
  shape.lineTo(fromX, top);
  shape.closePath();
  return shape;
}

/** Extrudes a side-profile shape across the coach's width and turns it so the front faces +z. */
function sideExtrude(shape: Shape, width: number, bevel = 0) {
  const geometry = new ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geometry.translate(-LENGTH / 2, 0, -(width - bevel * 2) / 2);
  geometry.rotateY(-Math.PI / 2);
  return geometry;
}

function liveryTexture(fontFamily: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#fbbf24";
    context.font = `800 74px ${fontFamily}`;
    context.textBaseline = "middle";
    context.textAlign = "center";
    context.fillText("SHRI SWAMI TRAVELS", 512, 68);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export type Bus = { group: Group; wheels: Group[]; body: Group; wheelRadius: number; dispose(): void };

export function createBus(fontFamily: string): Bus {
  const group = new Group();
  const body = new Group();
  group.add(body);

  const paint = new MeshPhongMaterial({ color: BRAND.white, shininess: 70, specular: 0x666666 });
  const navy = new MeshPhongMaterial({ color: BRAND.navy, shininess: 60, specular: 0x333333 });
  const gold = new MeshPhongMaterial({ color: BRAND.gold, shininess: 80, specular: 0x886622 });
  const glass = new MeshPhongMaterial({ color: 0x0b1626, shininess: 120, specular: 0xbfd7ff });
  const rubber = new MeshPhongMaterial({ color: 0x15171b, shininess: 8 });
  const steel = new MeshPhongMaterial({ color: 0xb9c2cc, shininess: 90, specular: 0xffffff });
  const dark = new MeshPhongMaterial({ color: 0x1f2937, shininess: 20 });
  const headlight = new MeshBasicMaterial({ color: 0xfff3c4 });
  const taillight = new MeshBasicMaterial({ color: 0xff2a2a });
  const marker = new MeshBasicMaterial({ color: 0xffb020 });
  const geometries: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(geometry: T) => (geometries.push(geometry), geometry);

  body.add(new Mesh(track(sideExtrude(bodyProfile(), WIDTH, 0.06)), paint));
  // Livery: navy skirt, gold pinstripes, dark window band. Slightly wider than the body so they read as paint.
  body.add(new Mesh(track(sideExtrude(skirtProfile(), WIDTH + 0.02)), navy));
  body.add(new Mesh(track(sideExtrude(band(0.05, LENGTH - 0.02, 1.16, 1.3), WIDTH + 0.02)), gold));
  body.add(new Mesh(track(sideExtrude(band(0.45, LENGTH - 1.15, 1.7, 1.78), WIDTH + 0.02)), gold));
  body.add(new Mesh(track(sideExtrude(band(0.45, LENGTH - 1.25, 1.86, 3.0), WIDTH + 0.03)), glass));
  // Windscreen on the sloped front, plus a lit destination board above it.
  const windscreen = new Mesh(track(new BoxGeometry(WIDTH - 0.18, 1.62, 0.06)), glass);
  windscreen.position.set(0, 2.26, LENGTH / 2 - 0.12);
  windscreen.rotation.x = -Math.atan2(LENGTH + 0.02 - (LENGTH - 0.28), 3.05 - 1.45);
  body.add(windscreen);
  const destination = new Mesh(track(new BoxGeometry(1.7, 0.2, 0.05)), marker);
  destination.position.set(0, 3.13, LENGTH / 2 - 0.4);
  destination.rotation.x = windscreen.rotation.x;
  body.add(destination);

  const bumper = new BoxGeometry(WIDTH + 0.04, 0.3, 0.18);
  track(bumper);
  const frontBumper = new Mesh(bumper, dark);
  frontBumper.position.set(0, 0.6, LENGTH / 2 + 0.06);
  const rearBumper = new Mesh(bumper, dark);
  rearBumper.position.set(0, 0.6, -LENGTH / 2 - 0.04);
  body.add(frontBumper, rearBumper);

  const grille = new Mesh(track(new BoxGeometry(1.3, 0.32, 0.04)), navy);
  grille.position.set(0, 1.02, LENGTH / 2 + 0.03);
  body.add(grille);

  const lamp = track(new BoxGeometry(0.42, 0.16, 0.05));
  for (const side of [-1, 1]) {
    const head = new Mesh(lamp, headlight);
    head.position.set(side * 0.86, 0.98, LENGTH / 2 + 0.04);
    const tail = new Mesh(lamp, taillight);
    tail.position.set(side * 0.9, 1.05, -LENGTH / 2 - 0.02);
    tail.scale.set(0.6, 2.2, 1);
    body.add(head, tail);

    // Tall "rabbit ear" mirrors, typical of Indian tourist coaches.
    const arm = new Mesh(track(new BoxGeometry(0.05, 0.05, 0.6)), dark);
    arm.position.set(side * 1.25, 2.95, LENGTH / 2 + 0.2);
    arm.rotation.y = side * 0.5;
    const mirror = new Mesh(track(new BoxGeometry(0.1, 0.42, 0.2)), dark);
    mirror.position.set(side * 1.42, 2.7, LENGTH / 2 + 0.42);
    body.add(arm, mirror);
  }

  // Roof: air-conditioning unit, two escape hatches and navy roof edges.
  const roofGrey = new MeshPhongMaterial({ color: 0xd5dae1, shininess: 40 });
  const ac = new Mesh(track(new BoxGeometry(1.6, 0.26, 3.0)), roofGrey);
  ac.position.set(0, 3.5, -0.8);
  body.add(ac);
  const hatch = track(new BoxGeometry(0.8, 0.07, 0.8));
  for (const z of [2.6, -3.9]) {
    const lid = new Mesh(hatch, dark);
    lid.position.set(0, 3.41, z);
    body.add(lid);
  }
  const roofEdge = track(new BoxGeometry(0.1, 0.06, LENGTH - 1.4));
  for (const side of [-1, 1]) {
    const edge = new Mesh(roofEdge, navy);
    edge.position.set(side * (WIDTH / 2 - 0.12), 3.4, -0.4);
    body.add(edge);
  }

  // Company name on both sides of the skirt.
  const nameTexture = liveryTexture(fontFamily);
  const nameMaterial = new MeshBasicMaterial({ map: nameTexture, transparent: true, side: DoubleSide, depthWrite: false });
  const namePlane = track(new PlaneGeometry(6.4, 0.8));
  for (const side of [-1, 1]) {
    const name = new Mesh(namePlane, nameMaterial);
    name.position.set(side * (WIDTH / 2 + 0.025), 0.82, -0.4);
    name.rotation.y = side * (Math.PI / 2);
    body.add(name);
  }

  // Wheels (rotate about x as the coach rolls).
  const tyre = track(new CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.34, 20));
  tyre.rotateZ(Math.PI / 2);
  const hub = track(new CylinderGeometry(0.26, 0.26, 0.36, 12));
  hub.rotateZ(Math.PI / 2);
  const spoke = track(new BoxGeometry(0.37, 0.06, 0.42));
  const wheels: Group[] = [];
  for (const axle of AXLES) {
    for (const side of [-1, 1]) {
      const wheel = new Group();
      wheel.add(new Mesh(tyre, rubber), new Mesh(hub, steel), new Mesh(spoke, dark));
      wheel.position.set(side * (WIDTH / 2 - 0.12), WHEEL_RADIUS, axle - LENGTH / 2);
      wheels.push(wheel);
      group.add(wheel);
    }
  }

  const materials = [roofGrey, paint, navy, gold, glass, rubber, steel, dark, headlight, taillight, marker, nameMaterial];
  return {
    group,
    wheels,
    body,
    wheelRadius: WHEEL_RADIUS,
    dispose() {
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      nameTexture.dispose();
    },
  };
}
