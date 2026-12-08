import { CatmullRomCurve3, Vector3 } from "three";

/** World units are metres. The road climbs a hillside towards -z. */
export const ROAD_HALF_WIDTH = 3.6;
/** India drives on the left, so the bus keeps to the left lane. */
export const LANE_OFFSET = 1.75;
const HAIRPIN_RADIUS = 14;
const LEG_HALF_LENGTH = 52;

type RoutePoint = { x: number; z: number; grade: number };

/**
 * Control points of the ghat road: a valley approach, four switchback legs joined by three
 * hairpin bends, then a ridge road up to a viewpoint. Height comes from a per-section gradient.
 */
export function buildRoutePoints(): Vector3[] {
  const points: RoutePoint[] = [];
  const add = (x: number, z: number, grade: number) => points.push({ x, z, grade });

  for (const [x, z] of [[-14, 150], [-8, 122], [5, 94], [8, 66], [-1, 40], [-5, 20], [0, 4]]) add(x, z, 0.02);
  add(13, -7, 0.03);

  const gap = HAIRPIN_RADIUS * 2;
  for (let leg = 0; leg < 4; leg++) {
    const dir = leg % 2 === 0 ? 1 : -1;
    const z = -12 - gap * leg;
    const from = leg === 0 ? 26 : -dir * LEG_HALF_LENGTH;
    const to = dir * LEG_HALF_LENGTH;
    const bulge = (leg % 2 === 0 ? 1 : -1) * 2.5;
    for (const u of [0, 0.25, 0.5, 0.75, 1]) add(from + (to - from) * u, z + bulge * Math.sin(Math.PI * u), 0.085);
    if (leg < 3) {
      // Hairpin: a half circle round the outside of the leg's end, ending on the next leg up.
      for (let i = 1; i < 6; i++) {
        const angle = (i * Math.PI) / 6;
        add(to + dir * HAIRPIN_RADIUS * Math.sin(angle), z - HAIRPIN_RADIUS + HAIRPIN_RADIUS * Math.cos(angle), 0.06);
      }
    }
  }

  for (const [x, z] of [[-64, -99], [-73, -109], [-77, -126], [-71, -147], [-55, -165], [-31, -177], [-4, -184], [21, -194], [38, -210], [46, -229]]) {
    add(x, z, 0.035);
  }

  let y = 0;
  return points.map((point, index) => {
    if (index > 0) {
      const previous = points[index - 1];
      y += Math.hypot(point.x - previous.x, point.z - previous.z) * point.grade;
    }
    return new Vector3(point.x, y, point.z);
  });
}

export type Road = {
  curve: CatmullRomCurve3;
  length: number;
  /** Evenly spaced samples (every `step` metres) for building geometry. */
  step: number;
  positions: Vector3[];
  tangents: Vector3[];
  pointAt(distance: number, target?: Vector3): Vector3;
  tangentAt(distance: number, target?: Vector3): Vector3;
  /** Signed turn rate in radians per metre around `distance` (positive = turning left). */
  turnRateAt(distance: number, span?: number): number;
};

export function createRoad(step = 1): Road {
  const curve = new CatmullRomCurve3(buildRoutePoints(), false, "centripetal", 0.5);
  curve.arcLengthDivisions = 3000;
  const length = curve.getLength();
  const count = Math.floor(length / step) + 1;
  const positions: Vector3[] = [];
  const tangents: Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const u = Math.min(1, (i * step) / length);
    positions.push(curve.getPointAt(u));
    tangents.push(curve.getTangentAt(u));
  }

  const clampU = (distance: number) => Math.min(1, Math.max(0, distance / length));
  const pointAt = (distance: number, target = new Vector3()) => curve.getPointAt(clampU(distance), target);
  const tangentAt = (distance: number, target = new Vector3()) => curve.getTangentAt(clampU(distance), target);
  const a = new Vector3();
  const b = new Vector3();
  const turnRateAt = (distance: number, span = 8) => {
    tangentAt(distance - span, a).setY(0).normalize();
    tangentAt(distance + span, b).setY(0).normalize();
    const angle = Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z);
    // atan2(cross, dot) on the x/z plane: a left turn when heading -z gives a negative cross, so flip it.
    return -angle / (span * 2);
  };

  return { curve, length, step, positions, tangents, pointAt, tangentAt, turnRateAt };
}

/** Unit vector pointing to the driver's right for a travel direction (y-up world). */
export function rightOf(tangent: Vector3, target = new Vector3()) {
  return target.set(-tangent.z, 0, tangent.x).normalize();
}
