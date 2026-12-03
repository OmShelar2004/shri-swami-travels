import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { ROAD_HALF_WIDTH, rightOf, type Road } from "./road";
import { fbm, seededRandom, smoothstep, type Terrain } from "./terrain";

export type Quality = "high" | "lite";

export const SUN_DIRECTION = new Vector3(-0.45, 0.32, -0.83).normalize();
const HAZE = new Color(0xd9c4a0);

type Disposable = { dispose(): void };

function canvasTexture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) draw(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Asphalt with white edge lines and a dashed centre line. One tile covers 12 m of road. */
function roadTexture(anisotropy: number) {
  const texture = canvasTexture(256, 512, (context) => {
    context.fillStyle = "#3c3f44";
    context.fillRect(0, 0, 256, 512);
    const random = seededRandom(7);
    for (let i = 0; i < 2600; i++) {
      const shade = 48 + Math.floor(random() * 34);
      context.fillStyle = `rgb(${shade},${shade + 1},${shade + 4})`;
      context.fillRect(random() * 256, random() * 512, 1.5, 1.5);
    }
    context.fillStyle = "rgba(20,20,22,0.35)";
    context.fillRect(60, 0, 26, 512);
    context.fillRect(170, 0, 26, 512);
    context.fillStyle = "#e9e6dc";
    context.fillRect(10, 0, 7, 512);
    context.fillRect(239, 0, 7, 512);
    context.fillStyle = "#f1d27a";
    context.fillRect(124, 0, 8, 250);
  });
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = anisotropy;
  return texture;
}

function glowTexture(inner: string, outer: string) {
  return canvasTexture(128, 128, (context) => {
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, inner);
    gradient.addColorStop(1, outer);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  });
}

/** A flat ribbon following the road, `halfWidth` either side of the centre line. */
function ribbon(road: Road, halfWidth: number, lift: number, metresPerTile: number) {
  const count = road.positions.length;
  const positions = new Float32Array(count * 2 * 3);
  const uvs = new Float32Array(count * 2 * 2);
  const indices: number[] = [];
  const right = new Vector3();
  for (let i = 0; i < count; i++) {
    const point = road.positions[i];
    rightOf(road.tangents[i], right);
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? -1 : 1;
      const offset = (i * 2 + side) * 3;
      positions[offset] = point.x + right.x * halfWidth * sign;
      positions[offset + 1] = point.y + lift;
      positions[offset + 2] = point.z + right.z * halfWidth * sign;
      uvs[(i * 2 + side) * 2] = side;
      uvs[(i * 2 + side) * 2 + 1] = (i * road.step) / metresPerTile;
    }
    if (i < count - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function sky(disposables: Disposable[]) {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      zenith: { value: new Color(0x3d6aa8) },
      horizon: { value: new Color(0xf2cf9a) },
      sunColor: { value: new Color(0xffe2a8) },
      sunDirection: { value: SUN_DIRECTION },
    },
    vertexShader: `varying vec3 vDirection;
      void main() { vDirection = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 zenith; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sunDirection; varying vec3 vDirection;
      void main() {
        float h = clamp(vDirection.y, 0.0, 1.0);
        vec3 color = mix(horizon, zenith, pow(h, 0.55));
        float sun = max(dot(normalize(vDirection), sunDirection), 0.0);
        color += sunColor * (pow(sun, 8.0) * 0.35 + pow(sun, 220.0) * 1.4);
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
  const geometry = new SphereGeometry(1800, 32, 16);
  disposables.push(material, geometry);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

/** Layers of distant ridgelines in a ring around the route, fading into the haze. */
function distantRanges(disposables: Disposable[], center: Vector3) {
  const group = new Group();
  const layers = [
    { radius: 520, height: 70, color: 0x5c7a6a, seed: 1.7 },
    { radius: 720, height: 110, color: 0x7d8fa0, seed: 4.2 },
    { radius: 980, height: 165, color: 0x9fa9bb, seed: 8.9 },
  ];
  for (const layer of layers) {
    const segments = 220;
    const positions = new Float32Array((segments + 1) * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const x = Math.cos(angle) * layer.radius;
      const z = Math.sin(angle) * layer.radius;
      const peak = layer.height * (0.45 + 0.55 * (fbm(Math.cos(angle) * 3 + layer.seed, Math.sin(angle) * 3 - layer.seed, 5) * 0.9 + 0.5));
      positions.set([x, -60, z, x, peak, z], i * 6);
      if (i < segments) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    const material = new MeshBasicMaterial({ color: layer.color, side: DoubleSide });
    disposables.push(geometry, material);
    const mesh = new Mesh(geometry, material);
    mesh.position.set(center.x, 0, center.z);
    group.add(mesh);
  }
  return group;
}

function terrainMesh(terrain: Terrain, center: Vector3, quality: Quality, disposables: Disposable[]) {
  const size = 760;
  const segments = quality === "high" ? 230 : 140;
  const geometry = new PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(center.x, 0, center.z);
  const position = geometry.getAttribute("position") as BufferAttribute;
  const colors = new Float32Array(position.count * 3);
  const grass = new Color(0x6a8f40);
  const darkGrass = new Color(0x46692f);
  const laterite = new Color(0x7e4c31);
  const rock = new Color(0x77705f);
  const color = new Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    position.setY(i, terrain.heightAt(x, z));
  }
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute("normal") as BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const steep = 1 - normal.getY(i);
    const d = terrain.nearestRoad(x, z).distance;
    color.copy(grass).lerp(darkGrass, fbm(x * 0.03, z * 0.03, 2) * 0.5 + 0.5);
    color.lerp(rock, smoothstep(0.25, 0.55, steep));
    // Red laterite earth along the road edges, as on Sahyadri ghat roads.
    color.lerp(laterite, (1 - smoothstep(4.5, 7, d)) * 0.7);
    colors.set([color.r, color.g, color.b], i * 3);
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  const material = new MeshLambertMaterial({ vertexColors: true });
  disposables.push(geometry, material);
  return new Mesh(geometry, material);
}

/** Black-and-yellow parapet blocks on the valley side, and chevron signs on the hairpins. */
function roadside(road: Road, terrain: Terrain, disposables: Disposable[]) {
  const group = new Group();
  const blockGeometry = new BoxGeometry(0.42, 0.62, 0.9);
  blockGeometry.translate(0, 0.31, 0);
  const blockMaterial = new MeshLambertMaterial({ color: 0xffffff });
  const placements: { matrix: Matrix4; yellow: boolean }[] = [];
  const right = new Vector3();
  const dummy = new Object3D();
  const every = Math.round(2.6 / road.step);
  for (let i = 0; i < road.positions.length; i += every) {
    const point = road.positions[i];
    rightOf(road.tangents[i], right);
    for (const side of [-1, 1]) {
      const x = point.x + right.x * side * (ROAD_HALF_WIDTH + 0.7);
      const z = point.z + right.z * side * (ROAD_HALF_WIDTH + 0.7);
      const drop = point.y - terrain.heightAt(point.x + right.x * side * 9, point.z + right.z * side * 9);
      if (drop < 1.6) continue;
      dummy.position.set(x, point.y - 0.05, z);
      dummy.lookAt(x + road.tangents[i].x, point.y - 0.05, z + road.tangents[i].z);
      dummy.updateMatrix();
      placements.push({ matrix: dummy.matrix.clone(), yellow: Math.floor(i / every) % 2 === 0 });
    }
  }
  const blocks = new InstancedMesh(blockGeometry, blockMaterial, Math.max(1, placements.length));
  const yellow = new Color(0xf2c230);
  const black = new Color(0x1c1c1c);
  placements.forEach((placement, index) => {
    blocks.setMatrixAt(index, placement.matrix);
    blocks.setColorAt(index, placement.yellow ? yellow : black);
  });
  blocks.count = placements.length;
  group.add(blocks);

  // Chevron boards wherever the road turns sharply.
  const chevronTexture = canvasTexture(256, 128, (context) => {
    context.fillStyle = "#f6c544";
    context.fillRect(0, 0, 256, 128);
    context.fillStyle = "#151515";
    for (const x of [40, 110, 180]) {
      context.beginPath();
      context.moveTo(x, 18);
      context.lineTo(x + 40, 64);
      context.lineTo(x, 110);
      context.lineTo(x + 22, 110);
      context.lineTo(x + 62, 64);
      context.lineTo(x + 22, 18);
      context.closePath();
      context.fill();
    }
  });
  const chevronMaterial = new MeshBasicMaterial({ map: chevronTexture });
  const chevronGeometry = new PlaneGeometry(1.5, 0.75);
  const postGeometry = new CylinderGeometry(0.05, 0.05, 1.8, 6);
  postGeometry.translate(0, 0.9, 0);
  const postMaterial = new MeshLambertMaterial({ color: 0x9ca3af });
  const tangent = new Vector3();
  let lastSign = -Infinity;
  for (let distance = 20; distance < road.length - 20; distance += 4) {
    const turn = road.turnRateAt(distance, 6);
    if (Math.abs(turn) < 0.045 || distance - lastSign < 14) continue;
    lastSign = distance;
    const point = road.pointAt(distance);
    road.tangentAt(distance, tangent);
    rightOf(tangent, right);
    const outside = turn > 0 ? 1 : -1;
    const x = point.x + right.x * outside * (ROAD_HALF_WIDTH + 1.6);
    const z = point.z + right.z * outside * (ROAD_HALF_WIDTH + 1.6);
    const sign = new Group();
    sign.position.set(x, point.y, z);
    sign.lookAt(x - tangent.x, point.y, z - tangent.z);
    const board = new Mesh(chevronGeometry, chevronMaterial);
    board.position.y = 2.1;
    // Chevrons point the way the road turns.
    if (outside < 0) board.scale.x = -1;
    sign.add(new Mesh(postGeometry, postMaterial), board);
    group.add(sign);
  }
  disposables.push(blockGeometry, blockMaterial, chevronTexture, chevronMaterial, chevronGeometry, postGeometry, postMaterial);
  return group;
}

/** Street lights on the hill side, every 45 m. */
function streetLights(road: Road, disposables: Disposable[]) {
  const pole = new CylinderGeometry(0.08, 0.11, 7, 6);
  pole.translate(0, 3.5, 0);
  const arm = new BoxGeometry(0.08, 0.08, 1.9);
  arm.translate(0, 6.95, 0.9);
  const head = new BoxGeometry(0.34, 0.14, 0.6);
  head.translate(0, 6.86, 1.75);
  const metal = new MeshLambertMaterial({ color: 0x8b95a3 });
  const lamp = new MeshBasicMaterial({ color: 0xffe3a3 });
  const positions: Matrix4[] = [];
  const dummy = new Object3D();
  const tangent = new Vector3();
  const right = new Vector3();
  for (let distance = 30; distance < road.length; distance += 45) {
    const point = road.pointAt(distance);
    road.tangentAt(distance, tangent);
    rightOf(tangent, right);
    const side = road.turnRateAt(distance, 10) > 0 ? -1 : 1;
    dummy.position.set(point.x + right.x * side * (ROAD_HALF_WIDTH + 1.2), point.y - 0.2, point.z + right.z * side * (ROAD_HALF_WIDTH + 1.2));
    dummy.lookAt(point.x, point.y - 0.2, point.z);
    dummy.updateMatrix();
    positions.push(dummy.matrix.clone());
  }
  const group = new Group();
  for (const [geometry, material] of [[pole, metal], [arm, metal], [head, lamp]] as const) {
    const mesh = new InstancedMesh(geometry, material, positions.length);
    positions.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    group.add(mesh);
  }
  disposables.push(pole, arm, head, metal, lamp);
  return group;
}

/** Pushes vertices in or out by a smooth noise so canopies look irregular rather than geometric. */
function lumpy(geometry: BufferGeometry, amount: number, seed: number) {
  geometry.deleteAttribute("normal");
  geometry.deleteAttribute("uv");
  const merged = mergeVertices(geometry);
  geometry.dispose();
  const position = merged.getAttribute("position") as BufferAttribute;
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    const push = 1 + amount * fbm(point.x * 0.9 + seed + point.y * 0.7, point.z * 0.9 - seed - point.y * 0.4, 3);
    position.setXYZ(i, point.x * push, point.y * push, point.z * push);
  }
  return merged;
}

/** A broadleaf canopy made of three overlapping irregular clumps. */
function broadleafGeometry() {
  const clumps = [
    { r: 2.1, x: 0, y: 5.0, z: 0 },
    { r: 1.6, x: 1.3, y: 4.2, z: 0.5 },
    { r: 1.5, x: -1.1, y: 4.4, z: -0.6 },
  ].map((clump, index) => {
    const geometry = lumpy(new IcosahedronGeometry(clump.r, 2), 0.32, index * 3.7);
    geometry.translate(clump.x, clump.y, clump.z);
    return geometry;
  });
  const canopy = mergeGeometries(clumps);
  clumps.forEach((geometry) => geometry.dispose());
  canopy.computeVertexNormals();
  return canopy;
}

/** A conifer made of stacked, slightly ragged tiers. */
function coniferGeometry() {
  const tiers = [
    { r: 1.9, h: 3.6, y: 3.4 },
    { r: 1.45, h: 3.0, y: 5.2 },
    { r: 0.95, h: 2.6, y: 6.9 },
  ].map((tier, index) => {
    const geometry = lumpy(new ConeGeometry(tier.r, tier.h, 9, 2), 0.18, 11 + index);
    geometry.translate(0, tier.y, 0);
    return geometry;
  });
  const tree = mergeGeometries(tiers);
  tiers.forEach((geometry) => geometry.dispose());
  tree.computeVertexNormals();
  return tree;
}

/** Mixed forest: irregular broadleaf trees with some taller conifers, kept clear of the road and hoardings. */
function forest(terrain: Terrain, center: Vector3, quality: Quality, clearings: Vector3[], disposables: Disposable[]) {
  const random = seededRandom(42);
  const total = quality === "high" ? 2400 : 900;
  const broadleaf = broadleafGeometry();
  const conifer = coniferGeometry();
  const trunk = new CylinderGeometry(0.16, 0.28, 3.4, 6);
  trunk.translate(0, 1.7, 0);
  const leafMaterial = new MeshLambertMaterial({ color: 0xffffff });
  const trunkMaterial = new MeshLambertMaterial({ color: 0x4a3526 });
  const broad: Matrix4[] = [];
  const cone: Matrix4[] = [];
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const scale = new Vector3();
  const place = new Vector3();
  const up = new Vector3(0, 1, 0);
  let attempts = 0;
  while (broad.length + cone.length < total && attempts < total * 6) {
    attempts++;
    const x = center.x + (random() - 0.5) * 620;
    const z = center.z + (random() - 0.5) * 620;
    const near = terrain.nearestRoad(x, z);
    if (near.distance < 8.5 || near.distance > 240) continue;
    if (clearings.some((clear) => (clear.x - x) ** 2 + (clear.z - z) ** 2 < 30 * 30)) continue;
    // Trees grow in groves (a noise mask), denser near the road and sparser on far slopes.
    if (fbm(x * 0.018 + 5, z * 0.018 - 2, 3) < -0.08) continue;
    if (random() > 1 - smoothstep(20, 240, near.distance) * 0.7) continue;
    const s = 0.62 + random() * 0.5;
    place.set(x, terrain.heightAt(x, z) - 0.3, z);
    rotation.setFromAxisAngle(up, random() * Math.PI * 2);
    scale.set(s, s * (0.9 + random() * 0.35), s);
    matrix.compose(place, rotation, scale);
    (random() < 0.7 ? broad : cone).push(matrix.clone());
  }
  const group = new Group();
  const greens = [0x3d6b2c, 0x4a7a32, 0x335c28, 0x5b8536, 0x6b8a3a, 0x2f5226, 0x587a2c];
  const color = new Color();
  for (const [geometry, matrices] of [[broadleaf, broad], [conifer, cone]] as const) {
    const leaves = new InstancedMesh(geometry, leafMaterial, matrices.length);
    matrices.forEach((m, index) => {
      leaves.setMatrixAt(index, m);
      leaves.setColorAt(index, color.setHex(greens[Math.floor(random() * greens.length)]).multiplyScalar(0.92 + random() * 0.2));
    });
    group.add(leaves);
  }
  const trunks = new InstancedMesh(trunk, trunkMaterial, broad.length + cone.length);
  [...broad, ...cone].forEach((m, index) => trunks.setMatrixAt(index, m));
  group.add(trunks);
  disposables.push(broadleaf, conifer, trunk, leafMaterial, trunkMaterial);
  return group;
}

/** Soft low clouds sitting in the valleys. */
function mist(terrain: Terrain, center: Vector3, quality: Quality, disposables: Disposable[]) {
  const texture = glowTexture("rgba(255,250,240,0.85)", "rgba(255,250,240,0)");
  const material = new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0.4, fog: true });
  disposables.push(texture, material);
  const group = new Group();
  const random = seededRandom(9);
  const count = quality === "high" ? 26 : 12;
  for (let i = 0; i < count; i++) {
    const x = center.x + (random() - 0.5) * 520;
    const z = center.z + (random() - 0.5) * 520;
    if (terrain.nearestRoad(x, z).distance < 30) continue;
    const sprite = new Sprite(material);
    sprite.position.set(x, terrain.heightAt(x, z) + 8 + random() * 10, z);
    const size = 70 + random() * 90;
    sprite.scale.set(size, size * 0.32, 1);
    group.add(sprite);
  }
  return group;
}

export type Environment = { roadSurface: Mesh; dispose(): void };

export function buildEnvironment(scene: Scene, road: Road, terrain: Terrain, quality: Quality, anisotropy: number, clearings: Vector3[] = []): Environment {
  const disposables: Disposable[] = [];
  const center = new Vector3();
  road.positions.forEach((point) => center.add(point));
  center.divideScalar(road.positions.length);

  scene.background = HAZE.clone();
  scene.fog = new Fog(HAZE, quality === "high" ? 90 : 70, quality === "high" ? 1050 : 800);
  scene.add(new HemisphereLight(0xdce8ff, 0x5a4a2c, 1.7));
  const sun = new DirectionalLight(0xffd7a0, 3.1);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(400);
  scene.add(sun);

  scene.add(sky(disposables));
  scene.add(distantRanges(disposables, center));
  scene.add(terrainMesh(terrain, center, quality, disposables));

  const shoulderGeometry = ribbon(road, ROAD_HALF_WIDTH + 0.8, -0.06, 12);
  const shoulderMaterial = new MeshLambertMaterial({ color: 0x6f4a35, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  scene.add(new Mesh(shoulderGeometry, shoulderMaterial));
  const asphalt = roadTexture(anisotropy);
  const roadGeometry = ribbon(road, ROAD_HALF_WIDTH, 0.02, 12);
  const roadMaterial = new MeshLambertMaterial({ map: asphalt, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const roadSurface = new Mesh(roadGeometry, roadMaterial);
  scene.add(roadSurface);
  disposables.push(shoulderGeometry, shoulderMaterial, asphalt, roadGeometry, roadMaterial);

  scene.add(roadside(road, terrain, disposables));
  scene.add(streetLights(road, disposables));
  scene.add(forest(terrain, center, quality, clearings, disposables));
  scene.add(mist(terrain, center, quality, disposables));

  return { roadSurface, dispose: () => disposables.forEach((item) => item.dispose()) };
}
