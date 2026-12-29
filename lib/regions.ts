// Encloses a halo's starting particles the ways the project did, and measures what each one lets in.
import { eigen } from './eigen';

export const shapes = [
  { key: 'sphere', label: 'Sphere' },
  { key: 'ellipsoid', label: 'Ellipsoid' },
  { key: 'box', label: 'Box' },
] as const;
export type ShapeKey = (typeof shapes)[number]['key'];

/** Reads a geometry code from Table 1 of Griffen et al. (2016), such as EB4. */
export function geometry(code: string) {
  return {
    shape: (code[0] === 'B' ? 'box' : 'ellipsoid') as ShapeKey,
    grow: { A: 1, X: 1.05, B: 1.1, C: 1.2 }[code[1]] ?? 1,
    /** How many virial radii of today's halo the region must hold. */
    reach: (code[2] === '5' ? 5 : 4) as 4 | 5,
  };
}

export type Vec = [number, number, number];

export interface Region {
  centre: Vec;
  /** Three perpendicular half-axes, as vectors. */
  axes: [Vec, Vec, Vec];
  box: boolean;
  /** In (Mpc/h)^3. */
  volume: number;
}

function invert(m: number[][]) {
  const n = m.length;
  const a = m.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    [a[i], a[p]] = [a[p], a[i]];
    const d = a[i][i];
    for (let c = 0; c < 2 * n; c++) a[i][c] /= d;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = a[r][i];
      for (let c = 0; c < 2 * n; c++) a[r][c] -= f * a[i][c];
    }
  }
  return a.map((row) => row.slice(n));
}

/** Smallest ellipsoid round a set of points (Khachiyan's method), scaled at the end to hold them all. */
function ellipsoid(points: Vec[]): Omit<Region, 'volume'> {
  const n = points.length;
  const weight = new Float64Array(n).fill(1 / n);
  for (let round = 0; round < 250; round++) {
    const m = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    points.forEach((p, k) => {
      const q = [...p, 1];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) m[i][j] += weight[k] * q[i] * q[j];
    });
    const inverse = invert(m);
    let worst = 0;
    let at = 0;
    points.forEach((p, k) => {
      const q = [...p, 1];
      let value = 0;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) value += q[i] * inverse[i][j] * q[j];
      if (value > worst) {
        worst = value;
        at = k;
      }
    });
    if (worst < 4.02) break;
    const step = (worst - 4) / (4 * (worst - 1));
    for (let k = 0; k < n; k++) weight[k] *= 1 - step;
    weight[at] += step;
  }
  const centre: Vec = [0, 0, 0];
  points.forEach((p, k) => p.forEach((v, i) => (centre[i] += weight[k] * v)));
  const spread = Array.from({ length: 3 }, () => [0, 0, 0]);
  points.forEach((p, k) => {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        spread[i][j] += 3 * weight[k] * (p[i] - centre[i]) * (p[j] - centre[j]);
  });
  const { values, vectors } = eigen(spread);
  const axes = vectors.map((v, i) => v.map((x) => x * Math.sqrt(values[i]))) as Region['axes'];
  const region = { centre, axes, box: false };
  const scale = Math.max(...points.map((p) => depth(region, p)));
  return { ...region, axes: axes.map((v) => v.map((x) => x * scale)) as Region['axes'] };
}

/** Smallest sphere round a set of points (Badoiu and Clarkson's method). */
function sphere(points: Vec[]): Omit<Region, 'volume'> {
  const centre: Vec = [...points[0]];
  const away = (p: Vec) => Math.hypot(...p.map((v, i) => v - centre[i]));
  for (let round = 1; round <= 2000; round++) {
    const far = points.reduce((a, b) => (away(b) > away(a) ? b : a));
    for (let i = 0; i < 3; i++) centre[i] += (far[i] - centre[i]) / (round + 1);
  }
  const r = Math.max(...points.map(away));
  return {
    centre,
    axes: [
      [r, 0, 0],
      [0, r, 0],
      [0, 0, r],
    ],
    box: false,
  };
}

function cuboid(points: Vec[]): Omit<Region, 'volume'> {
  const low: Vec = [Infinity, Infinity, Infinity];
  const high: Vec = [-Infinity, -Infinity, -Infinity];
  for (const p of points)
    for (let i = 0; i < 3; i++) {
      low[i] = Math.min(low[i], p[i]);
      high[i] = Math.max(high[i], p[i]);
    }
  const half = low.map((v, i) => (high[i] - v) / 2);
  return {
    centre: low.map((v, i) => v + half[i]) as Vec,
    axes: [
      [half[0], 0, 0],
      [0, half[1], 0],
      [0, 0, half[2]],
    ],
    box: true,
  };
}

/** Where a point sits: 0 at the centre, 1 on the surface. */
export function depth(region: Omit<Region, 'volume'>, p: Vec) {
  const along = region.axes.map((axis) => {
    const square = axis[0] ** 2 + axis[1] ** 2 + axis[2] ** 2;
    return axis.reduce((sum, v, i) => sum + v * (p[i] - region.centre[i]), 0) / square;
  });
  return region.box
    ? Math.max(...along.map(Math.abs))
    : Math.hypot(along[0], along[1], along[2]);
}

export function enclose(points: Vec[], shape: ShapeKey, grow: number): Region {
  const tight = { sphere, ellipsoid, box: cuboid }[shape](points);
  const axes = tight.axes.map((v) => v.map((x) => x * grow)) as Region['axes'];
  const lengths = axes.map((v) => Math.hypot(...v));
  return {
    ...tight,
    axes,
    volume: lengths[0] * lengths[1] * lengths[2] * (tight.box ? 8 : (4 / 3) * Math.PI),
  };
}
