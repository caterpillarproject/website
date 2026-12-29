// Loads the particle files behind the method page and prepares them for drawing.
import type { CloudData } from '@/components/method-scene';
import method from '@/content/method.json';

const BOX = 100;

async function read(path: string) {
  const response = await fetch(`/data/method/${path}`);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.arrayBuffer();
}

/** How crowded each particle's neighbourhood is, from 0 to 1 on a log scale. */
export function crowding(p: Float32Array, cell: number, each: number, low: number, high: number) {
  const slots = 1 << 18;
  const counts = new Uint16Array(slots);
  const slot = (i: number) => {
    const x = Math.floor(p[i] / cell);
    const y = Math.floor(p[i + 1] / cell);
    const z = Math.floor(p[i + 2] / cell);
    return (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (slots - 1);
  };
  for (let i = 0; i < p.length; i += 3) counts[slot(i)]++;
  const out = new Uint8Array(p.length / 3);
  for (let i = 0; i < p.length; i += 3) {
    const value = Math.log10((counts[slot(i)] * each) / cell ** 3);
    out[i / 3] = 255 * Math.max(0, Math.min(1, (value - low) / (high - low)));
  }
  return out;
}

export async function loadVolume(): Promise<CloudData> {
  const raw = new Uint16Array(await read('volume.bin'));
  const side = method.volumeSide;
  const count = side ** 3;
  const moments = raw.length / 3 / count;
  const frames: Float32Array[] = [];
  for (let f = 0; f < moments; f++) {
    const frame = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) {
      let v = (raw[f * count * 3 + i] / 65536 - 0.5) * BOX;
      // the box repeats: follow particles that leave one side instead of jumping
      if (f) v -= BOX * Math.round((v - frames[f - 1][i]) / BOX);
      frame[i] = v;
    }
    frames.push(frame);
  }
  const grid = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const cell = [Math.floor(i / side / side), Math.floor(i / side) % side, i % side];
    for (let a = 0; a < 3; a++) {
      const v = ((cell[a] + 0.5) / side - 0.5) * BOX;
      grid[3 * i + a] = v;
      const shift = BOX * Math.round((frames[0][3 * i + a] - v) / BOX);
      if (shift) for (const frame of frames) frame[3 * i + a] -= shift;
    }
  }
  const each = (BOX / side) ** 3;
  return {
    frames,
    heat: frames.map((frame) => crowding(frame, 0.8, each, 1.1, 3.1)),
    kinds: new Float32Array(count).fill(1),
    grid,
  };
}

/** Centre and radius of every halo on the project's list, heaviest first. */
export async function loadHalos() {
  const raw = new Float32Array(await read('halos.bin'));
  const count = raw.length / 4;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++)
    for (let a = 0; a < 3; a++) positions[3 * i + a] = raw[4 * i + a] - BOX / 2;
  return positions;
}

const units = (raw: Int16Array, unit: number, count: number, from: number, width: number) =>
  Array.from({ length: raw.length / 3 / width }, (_, f) =>
    Float32Array.from(
      raw.subarray((f * width + from) * 3, (f * width + from + count) * 3),
      (v) => v * unit,
    ),
  );

/** Average position at each moment of the particles that finish within `radius`. */
export function track(frames: Float32Array[], radius: number) {
  const last = frames[frames.length - 1];
  const members: number[] = [];
  for (let i = 0; i < last.length; i += 3)
    if (Math.hypot(last[i], last[i + 1], last[i + 2]) < radius) members.push(i);
  return frames.map((frame) =>
    [0, 1, 2].map((a) => members.reduce((sum, i) => sum + frame[i + a], 0) / members.length),
  );
}

export type Follow = (typeof method.follow)[number];

/** The parent's particles near one halo, as offsets from its position today. */
export async function loadTrace(halo: Follow): Promise<CloudData> {
  const raw = new Int16Array(await read(`cat-${halo.id}.bin`));
  const frames = units(raw, 0.001, halo.traced, 0, halo.traced);
  return {
    frames,
    heat: frames.map((frame) => crowding(frame, 0.3, PARENT_CELL, 0.4, 3.4)),
    kinds: new Float32Array(halo.traced),
  };
}

export const PARENT_SPACING = BOX / 256;
const PARENT_CELL = PARENT_SPACING ** 3;

/** The same halo run again at each level of detail, then the heavy particles around it. */
export async function loadRuns(halo: Follow) {
  const raw = new Int16Array(await read(`run-${halo.id}.bin`));
  const width = halo.counts.reduce((a, b) => a + b, 0) + halo.heavy;
  let from = 0;
  const corner = halo.position.map((v, a) => v + halo.shift[a] + 0.375 * PARENT_SPACING);
  const levels = halo.counts.map((count, level): CloudData => {
    const frames = units(raw, 0.0005, count, from, width);
    from += count;
    const each = (PARENT_CELL / 8 ** level) * (halo.fine[level] / count);
    // the parent cell each particle was split from
    const spacing = PARENT_SPACING / 2 ** Math.max(0, level - 1);
    const grid = Float32Array.from(frames[0], (v, i) => {
      const at = corner[i % 3];
      return level ? (Math.floor((v + at) / spacing) + 0.5) * spacing - at : v;
    });
    return {
      frames,
      heat: frames.map((frame) => crowding(frame, 0.06, each, 1, 5.2)),
      kinds: new Float32Array(count).fill(2),
      grid,
    };
  });
  const heavy = units(raw, 0.0005, halo.heavy, from, width);
  return {
    path: track(levels[2].frames, 0.25),
    levels,
    heavy: {
      frames: heavy,
      heat: heavy.map(() => new Uint8Array(halo.heavy).fill(150)),
      kinds: new Float32Array(halo.heavy),
    } satisfies CloudData,
  };
}
