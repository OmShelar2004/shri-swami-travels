import {
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from "three";
import { drawCoachFront, drawCoachRear, drawCoachSide, END_SIZE, SIDE_SIZE } from "./bus-livery";

export const BRAND = { navy: 0x08214a, deepNavy: 0x06152d, gold: 0xfbbf24, white: 0xf8fafc };

const LENGTH = 12;
const WIDTH = 2.5;
const FLOOR = 0.42;
const ROOF = 3.38;
const ARCH = 0.68;
const WHEEL_RADIUS = 0.53;
const AXLES = [3.1, 9.5]; // distance from the rear, in metres (matches the livery artwork)

/** Side profile of the coach (x = forward from the rear, y = up), with wheel arches cut in. */
function bodyProfile() {
  const shape = new Shape();
  shape.moveTo(0.25, FLOOR);
  for (const axle of AXLES) {
    shape.lineTo(axle - ARCH, FLOOR);
    shape.absarc(axle, FLOOR, ARCH, Math.PI, 0, true);
  }
  shape.lineTo(LENGTH - 0.2, FLOOR);
  shape.quadraticCurveTo(LENGTH + 0.02, FLOOR, LENGTH + 0.02, FLOOR + 0.25);
  // Near-upright front with a tall windscreen, rounding into the roof.
  shape.lineTo(LENGTH + 0.04, 1.3);
  shape.lineTo(LENGTH - 0.03, 3.05);
  shape.quadraticCurveTo(LENGTH - 0.08, ROOF, LENGTH - 0.55, ROOF);
  shape.lineTo(0.3, ROOF);
  shape.quadraticCurveTo(0, ROOF, 0, ROOF - 0.3);
  shape.lineTo(0, FLOOR + 0.2);
  shape.quadraticCurveTo(0, FLOOR, 0.25, FLOOR);
  return shape;
}

function canvasTexture(canvas: HTMLCanvasElement, anisotropy: number) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** A flat panel the shape of the coach's side, with UVs matching the livery canvas. */
function sidePanel(x: number) {
  const geometry = new ShapeGeometry(bodyProfile(), 16);
  const position = geometry.getAttribute("position") as BufferAttribute;
  const uv = geometry.getAttribute("uv") as BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / SIDE_SIZE.width, position.getY(i) / SIDE_SIZE.height);
  }
  // Shape x runs along the coach: turn it so it points forward (+z) and the face looks outwards (-x).
  geometry.translate(-LENGTH / 2, 0, 0);
  geometry.rotateY(-Math.PI / 2);
  geometry.translate(x, 0, 0);
  return geometry;
}

/** A rectangle showing rows v0..v1 of an end (front or rear) canvas. */
function endPanel(width: number, height: number, v0: number, v1: number) {
  const geometry = new PlaneGeometry(width, height);
  const uv = geometry.getAttribute("uv") as BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0));
  return geometry;
}

export type Bus = { group: Group; wheels: Group[]; body: Group; wheelRadius: number; dispose(): void };

export function createBus(fontFamily: string, anisotropy = 8): Bus {
  const group = new Group();
  const body = new Group();
  group.add(body);

  const geometries: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(geometry: T) => (geometries.push(geometry), geometry);
  const paint = new MeshPhongMaterial({ color: BRAND.white, shininess: 70, specular: 0x555555 });
  const black = new MeshPhongMaterial({ color: 0x0b0d10, shininess: 40, specular: 0x333333 });
  const rubber = new MeshPhongMaterial({ color: 0x15171b, shininess: 8 });
  const chrome = new MeshPhongMaterial({ color: 0xd7dde4, shininess: 120, specular: 0xffffff });
  const hubDark = new MeshPhongMaterial({ color: 0x5b6370, shininess: 60 });
  const roofGrey = new MeshPhongMaterial({ color: 0xe8ebef, shininess: 40 });
  const tailLamp = new MeshBasicMaterial({ color: 0xff3030 });
  const headLamp = new MeshBasicMaterial({ color: 0xffffff });

  // White shell.
  const shell = new ExtrudeGeometry(bodyProfile(), { depth: WIDTH - 0.12, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelOffset: -0.06, bevelSegments: 3, curveSegments: 16 });
  shell.translate(-LENGTH / 2, 0, -(WIDTH - 0.12) / 2);
  shell.rotateY(-Math.PI / 2);
  body.add(new Mesh(track(shell), paint));

  // Painted livery on both sides, the front and the rear.
  const rightSkin = canvasTexture(drawCoachSide(true, fontFamily), anisotropy);
  const leftSkin = canvasTexture(drawCoachSide(false, fontFamily), anisotropy);
  // The left panel is seen from behind, so flip its picture back the right way round.
  leftSkin.repeat.set(-1, 1);
  leftSkin.offset.set(1, 0);
  const frontSkin = canvasTexture(drawCoachFront(), anisotropy);
  const rearSkin = canvasTexture(drawCoachRear(fontFamily), anisotropy);
  const skin = (map: CanvasTexture, side = DoubleSide) => new MeshPhongMaterial({ map, side, shininess: 90, specular: 0x4a4a4a });
  const rightMaterial = skin(rightSkin);
  const leftMaterial = skin(leftSkin);
  const frontMaterial = skin(frontSkin);
  const rearMaterial = skin(rearSkin);
  body.add(new Mesh(track(sidePanel(-(WIDTH / 2 + 0.012))), rightMaterial));
  body.add(new Mesh(track(sidePanel(WIDTH / 2 + 0.012)), leftMaterial));

  const endHeight = END_SIZE.top - END_SIZE.bottom;
  const lowerV = (1.3 - END_SIZE.bottom) / endHeight;
  const upperV = (3.1 - END_SIZE.bottom) / endHeight;
  const frontLower = new Mesh(track(endPanel(WIDTH - 0.08, 1.3 - END_SIZE.bottom, 0, lowerV)), frontMaterial);
  frontLower.position.set(0, (1.3 + END_SIZE.bottom) / 2, LENGTH / 2 + 0.04);
  const slope = Math.atan2(0.07, 1.75);
  const frontUpper = new Mesh(track(endPanel(WIDTH - 0.12, 1.8 / Math.cos(slope), lowerV, upperV)), frontMaterial);
  frontUpper.position.set(0, 2.2, LENGTH / 2 + 0.065 - 0.035);
  frontUpper.rotation.x = -slope;
  const rear = new Mesh(track(endPanel(WIDTH - 0.08, 3.08 - END_SIZE.bottom, 0, (3.08 - END_SIZE.bottom) / endHeight)), rearMaterial);
  rear.position.set(0, (3.08 + END_SIZE.bottom) / 2, -LENGTH / 2 - 0.012);
  rear.rotation.y = Math.PI;
  body.add(frontLower, frontUpper, rear);

  // Bumpers.
  const bumper = track(new BoxGeometry(WIDTH - 0.04, 0.16, 0.16));
  const frontBumper = new Mesh(bumper, black);
  frontBumper.position.set(0, 0.5, LENGTH / 2 + 0.06);
  const rearBumper = new Mesh(bumper, black);
  rearBumper.position.set(0, 0.5, -LENGTH / 2 - 0.05);
  body.add(frontBumper, rearBumper);

  // Glowing lamps: LED strips at the front, tall tail lamps on the rear corners.
  const ledStrip = track(new BoxGeometry(0.36, 0.025, 0.02));
  const tailStrip = track(new BoxGeometry(0.12, 1.1, 0.03));
  for (const side of [-1, 1]) {
    const led = new Mesh(ledStrip, headLamp);
    led.position.set(side * 0.97, 1.11, LENGTH / 2 + 0.055);
    const tail = new Mesh(tailStrip, tailLamp);
    tail.position.set(side * 1.13, 1.45, -LENGTH / 2 - 0.03);
    body.add(led, tail);

    // Curved "rabbit ear" mirrors reaching forward from the roof corners.
    const arm = new CatmullRomCurve3([
      new Vector3(side * 1.18, 3.1, LENGTH / 2 - 0.2),
      new Vector3(side * 1.42, 3.2, LENGTH / 2 + 0.2),
      new Vector3(side * 1.5, 3.0, LENGTH / 2 + 0.6),
      new Vector3(side * 1.44, 2.62, LENGTH / 2 + 0.72),
    ]);
    body.add(new Mesh(track(new TubeGeometry(arm, 20, 0.035, 6)), black));
    const head = new Mesh(track(new BoxGeometry(0.12, 0.42, 0.24)), black);
    head.position.set(side * 1.44, 2.42, LENGTH / 2 + 0.72);
    body.add(head);
  }

  // Roof-mounted air conditioning units, as on the artwork.
  const acFront = new Mesh(track(new BoxGeometry(1.9, 0.2, 3.4)), roofGrey);
  acFront.position.set(0, ROOF + 0.1, 0.2);
  const acRear = new Mesh(track(new BoxGeometry(1.7, 0.16, 1.4)), roofGrey);
  acRear.position.set(0, ROOF + 0.08, -4.4);
  const grilleSlats = track(new BoxGeometry(1.5, 0.02, 0.06));
  for (let i = 0; i < 6; i++) {
    const slat = new Mesh(grilleSlats, black);
    slat.position.set(0, ROOF + 0.205, -0.9 + i * 0.12);
    body.add(slat);
  }
  body.add(acFront, acRear);

  // Wheels: black tyres with polished hubs and wheel nuts (they rotate about x as the coach rolls).
  const tyre = track(new CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.32, 24));
  tyre.rotateZ(Math.PI / 2);
  const rim = track(new CylinderGeometry(0.34, 0.34, 0.34, 24));
  rim.rotateZ(Math.PI / 2);
  const cap = track(new CylinderGeometry(0.13, 0.13, 0.36, 16));
  cap.rotateZ(Math.PI / 2);
  const nut = track(new BoxGeometry(0.37, 0.045, 0.045));
  const wheels: Group[] = [];
  for (const axle of AXLES) {
    for (const side of [-1, 1]) {
      const wheel = new Group();
      wheel.add(new Mesh(tyre, rubber), new Mesh(rim, chrome), new Mesh(cap, hubDark));
      for (let i = 0; i < 8; i++) {
        const bolt = new Mesh(nut, hubDark);
        const angle = (i / 8) * Math.PI * 2;
        bolt.position.set(0, Math.cos(angle) * 0.21, Math.sin(angle) * 0.21);
        wheel.add(bolt);
      }
      wheel.position.set(side * (WIDTH / 2 - 0.16), WHEEL_RADIUS, axle - LENGTH / 2);
      wheels.push(wheel);
      group.add(wheel);
    }
  }

  const materials = [paint, black, rubber, chrome, hubDark, roofGrey, tailLamp, headLamp, rightMaterial, leftMaterial, frontMaterial, rearMaterial];
  const textures = [rightSkin, leftSkin, frontSkin, rearSkin];
  return {
    group,
    wheels,
    body,
    wheelRadius: WHEEL_RADIUS,
    dispose() {
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      textures.forEach((texture) => texture.dispose());
    },
  };
}
