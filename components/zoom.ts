// Shared by the walkthrough and its worker: settings, a simple halo finder and region tracing.
export const BASE = 128;
export const STEPS = 60;
export const A0 = 0.04;

/** An ellipse in the starting grid: centre, half-axes and rotation. */
export interface Region {
  x: number;
  y: number;
  a: number;
  b: number;
  angle: number;
}

export interface Job {
  seed: number;
  region: Region | null;
}

/** One run: particle positions per step (x, y pairs, 65536 = box width) and refinement levels. */
export interface Run {
  levels: Uint8Array;
  frames: Uint16Array[];
}

export interface Clump {
  x: number;
  y: number;
  radius: number;
  /** In parent particles. */
  mass: number;
}

export const nearest = (d: number) => d - Math.round(d);

export function inRegion(region: Region, x: number, y: number) {
  const dx = nearest(x - region.x);
  const dy = nearest(y - region.y);
  const c = Math.cos(region.angle);
  const s = Math.sin(region.angle);
  return ((dx * c + dy * s) / region.a) ** 2 + ((dy * c - dx * s) / region.b) ** 2 <= 1;
}

const OVERDENSITY = 25;

/**
 * Finds density peaks, then grows a circle round each until the mean density inside
 * falls to 25 times the average. Peaks inside a larger halo are returned as `inner`.
 */
export function findHalos(run: Run, step: number, mesh: number, least: number) {
  const at = run.frames[step];
  const grid = new Float32Array(mesh * mesh);
  for (let p = 0; p < run.levels.length; p++) {
    const i = (at[2 * p] * mesh) >> 16;
    const j = (at[2 * p + 1] * mesh) >> 16;
    grid[j * mesh + i] += 4 ** -run.levels[p];
  }
  const peaks: { x: number; y: number; height: number }[] = [];
  const near = (i: number, j: number) => grid[((j + mesh) % mesh) * mesh + ((i + mesh) % mesh)];
  for (let j = 0; j < mesh; j++) {
    for (let i = 0; i < mesh; i++) {
      let height = 0;
      let mx = 0;
      let my = 0;
      let top = true;
      for (let dj = -2; dj <= 2; dj++) {
        for (let di = -2; di <= 2; di++) {
          const value = near(i + di, j + dj);
          const own = near(i, j);
          if (value > own || (value === own && (dj < 0 || (dj === 0 && di < 0)))) top = false;
          if (Math.abs(di) < 2 && Math.abs(dj) < 2) {
            height += value;
            mx += value * di;
            my += value * dj;
          }
        }
      }
      if (top && height >= least)
        peaks.push({
          x: (i + 0.5 + mx / height) / mesh,
          y: (j + 0.5 + my / height) / mesh,
          height,
        });
    }
  }
  peaks.sort((a, b) => b.height - a.height);

  const BINS = 100;
  const REACH = 0.1;
  const grown = peaks.slice(0, 80).map(({ x, y, height }) => {
    const bins = new Float32Array(BINS);
    for (let p = 0; p < run.levels.length; p++) {
      const dx = nearest(at[2 * p] / 65536 - x);
      if (Math.abs(dx) >= REACH) continue;
      const r = Math.hypot(dx, nearest(at[2 * p + 1] / 65536 - y));
      if (r < REACH) bins[((r / REACH) * BINS) | 0] += 4 ** -run.levels[p];
    }
    let inside = 0;
    let radius = 0;
    let mass = 0;
    for (let b = 0; b < BINS; b++) {
      inside += bins[b];
      const r = ((b + 1) / BINS) * REACH;
      if (inside / (BASE * BASE * Math.PI * r * r) >= OVERDENSITY) {
        radius = r;
        mass = inside;
      } else if (b > 4) break;
    }
    return { x, y, radius, mass, height };
  });
  grown.sort((a, b) => b.mass - a.mass);

  const halos: Clump[] = [];
  const inner: Clump[] = [];
  for (const clump of grown) {
    const host = halos.some(
      (h) => Math.hypot(nearest(h.x - clump.x), nearest(h.y - clump.y)) < h.radius,
    );
    if (host) inner.push(clump);
    else if (clump.radius) halos.push(clump);
  }
  return { halos, inner };
}

/** The project's rules in miniature: a middling mass, and no partner of half that mass nearby. */
export function isCandidate(halo: Clump, halos: Clump[]) {
  return (
    halo.mass >= 120 &&
    halo.mass <= 700 &&
    !halos.some(
      (other) =>
        other !== halo &&
        other.mass >= halo.mass / 2 &&
        Math.hypot(nearest(other.x - halo.x), nearest(other.y - halo.y)) < 4 * halo.radius,
    )
  );
}

/** Particles within four radii of the halo today, and the ellipse that held them at the start. */
export function traceBack(run: Run, halo: Clump) {
  const last = run.frames[STEPS];
  const members: number[] = [];
  for (let p = 0; p < run.levels.length; p++)
    if (
      Math.hypot(nearest(last[2 * p] / 65536 - halo.x), nearest(last[2 * p + 1] / 65536 - halo.y)) <
      4 * halo.radius
    )
      members.push(p);

  // parent particles are numbered along the starting grid
  const start = members.map((p) => [
    nearest(((p % BASE) + 0.5) / BASE - halo.x),
    nearest((Math.floor(p / BASE) + 0.5) / BASE - halo.y),
  ]);
  const mx = start.reduce((sum, [x]) => sum + x, 0) / start.length;
  const my = start.reduce((sum, [, y]) => sum + y, 0) / start.length;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const [x, y] of start) {
    xx += (x - mx) ** 2;
    yy += (y - my) ** 2;
    xy += (x - mx) * (y - my);
  }
  const angle = Math.atan2(2 * xy, xx - yy) / 2;
  const mid = (xx + yy) / 2;
  const spread = Math.hypot((xx - yy) / 2, xy);
  const long = Math.sqrt((mid + spread) / start.length);
  const short = Math.sqrt((mid - spread) / start.length);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const reach = Math.max(
    ...start.map(([x, y]) =>
      Math.hypot(((x - mx) * c + (y - my) * s) / long, ((y - my) * c - (x - mx) * s) / short),
    ),
  );
  // 5% larger than the tightest fit, like the project's EX regions
  const size = reach * 1.05;
  const region: Region = {
    x: halo.x + mx,
    y: halo.y + my,
    a: long * size,
    b: short * size,
    angle,
  };
  return { members, region };
}
