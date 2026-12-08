import type { Road } from "./road";

/** Small deterministic random generator, so the scenery is the same on every visit. */
export function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x: number, y: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

/** Fractal noise in roughly [-1, 1]. */
export function fbm(x: number, y: number, octaves = 4) {
  let total = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let i = 0; i < octaves; i++) {
    total += valueNoise(x * frequency, y * frequency) * amplitude;
    frequency *= 2.03;
    amplitude *= 0.5;
  }
  return total;
}

export const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

export type RoadProximity = { distance: number; roadY: number; index: number };

export type Terrain = {
  heightAt(x: number, z: number): number;
  nearestRoad(x: number, z: number): RoadProximity;
};

/**
 * Hillside shaped around the road: it follows the road's height close by (so the switchbacks sit
 * on terraces), flattens under the carriageway, and rises into noisy mountains further away.
 */
export function createTerrain(road: Road): Terrain {
  const coarseEvery = Math.max(1, Math.round(4 / road.step));
  const coarse = road.positions.filter((_, index) => index % coarseEvery === 0);

  const nearestRoad = (x: number, z: number): RoadProximity => {
    let best = Infinity;
    let bestIndex = 0;
    for (let i = 0; i < coarse.length; i++) {
      const dx = coarse[i].x - x;
      const dz = coarse[i].z - z;
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        bestIndex = i * coarseEvery;
      }
    }
    // Refine on the fine samples around the coarse winner.
    const from = Math.max(0, bestIndex - coarseEvery);
    const to = Math.min(road.positions.length - 1, bestIndex + coarseEvery);
    for (let i = from; i <= to; i++) {
      const dx = road.positions[i].x - x;
      const dz = road.positions[i].z - z;
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        bestIndex = i;
      }
    }
    return { distance: Math.sqrt(best), roadY: road.positions[bestIndex].y, index: bestIndex };
  };

  const heightAt = (x: number, z: number) => {
    let weighted = 0;
    let weights = 0;
    for (let i = 0; i < coarse.length; i++) {
      const dx = coarse[i].x - x;
      const dz = coarse[i].z - z;
      const w = 1 / ((dx * dx + dz * dz + 30) ** 2);
      weighted += coarse[i].y * w;
      weights += w;
    }
    const base = weighted / weights;
    const near = nearestRoad(x, z);
    const d = near.distance;
    const relief = fbm(x * 0.011 + 3.1, z * 0.011 - 7.4) * (5 + smoothstep(10, 150, d) * 48);
    const ranges = smoothstep(60, 380, d) * (40 + fbm(x * 0.004, z * 0.004, 3) * 50);
    const natural = base + relief + ranges + 1.2;
    return near.roadY - 0.45 + (natural - (near.roadY - 0.45)) * smoothstep(5.5, 13, d);
  };

  return { heightAt, nearestRoad };
}
