// A two-dimensional version of the zoom-in technique, in a periodic box of width 1.
// Without a region it runs the parent: BASE x BASE particles. With one, it starts from the
// same random field, splits the particles inside the region twice (and once in a border
// around it), adds the smaller ripples they can carry, and runs again.
// Same method as universe.worker.ts: Zel'dovich start, particle mesh, Einstein-de Sitter.
import { fft1d, random } from './fft';
import { A0, BASE, type Job, type Region, STEPS, inRegion } from './zoom';

const FIELD = BASE * 4;

function fft2d(re: Float32Array, im: Float32Array, n: number, sign: number) {
  for (let y = 0; y < n; y++) fft1d(re, im, y * n, 1, n, sign);
  for (let x = 0; x < n; x++) fft1d(re, im, x, n, n, sign);
}

const wave = (i: number, n: number) => 2 * Math.PI * (i <= n / 2 ? i : i - n);

/** Turns density (in Fourier space) into the displacement that gathers it, x in re and y in im. */
function displacement(re: Float32Array, im: Float32Array, n: number, scale: number) {
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const p = j * n + i;
      const kx = i === n / 2 ? 0 : wave(i, n);
      const ky = j === n / 2 ? 0 : wave(j, n);
      const k2 = kx * kx + ky * ky;
      const f = k2 ? scale / k2 : 0;
      const dr = re[p] * f;
      const di = im[p] * f;
      re[p] = -kx * di - ky * dr;
      im[p] = kx * dr - ky * di;
    }
  }
  fft2d(re, im, n, 1);
}

function wrap(value: number) {
  const w = Math.fround(value - Math.floor(value));
  return w >= 1 ? 0 : w;
}

function sample(field: Float32Array, n: number, x: number, y: number) {
  const px = x * n;
  const py = y * n;
  const i = Math.min(n - 1, px | 0);
  const j = Math.min(n - 1, py | 0);
  const fx = px - i;
  const fy = py - j;
  const i1 = (i + 1) % n;
  const j0 = j * n;
  const j1 = ((j + 1) % n) * n;
  return (
    (field[j0 + i] * (1 - fx) + field[j0 + i1] * fx) * (1 - fy) +
    (field[j1 + i] * (1 - fx) + field[j1 + i1] * fx) * fy
  );
}

/** The random density field in Fourier space, today, in units of the mean density. */
function ripples(seed: number) {
  const rand = random(seed);
  const n = FIELD;
  const re = new Float32Array(n * n);
  const im = new Float32Array(n * n);
  for (let p = 0; p < re.length; p++)
    re[p] = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  fft2d(re, im, n, -1);
  let power = 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const p = j * n + i;
      const kx = wave(i, n);
      const ky = wave(j, n);
      const k = Math.hypot(kx, ky) / BASE;
      const f = k ? k ** -1.2 * (1 - Math.exp(-((k / 0.09) ** 2))) : 0;
      re[p] *= f;
      im[p] *= f;
      if (Math.max(Math.abs(kx), Math.abs(ky)) < Math.PI * BASE) power += re[p] ** 2 + im[p] ** 2;
    }
  }
  const scale = 3.2 / Math.sqrt(power);
  for (let p = 0; p < re.length; p++) {
    re[p] *= scale;
    im[p] *= scale;
  }
  return { re, im };
}

/** Keeps only the ripples that a grid of `size` particles a side can carry. */
function limit(field: { re: Float32Array; im: Float32Array }, size: number) {
  const n = FIELD;
  const re = field.re.slice();
  const im = field.im.slice();
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++)
      if (Math.max(Math.abs(wave(i, n)), Math.abs(wave(j, n))) >= Math.PI * size)
        re[j * n + i] = im[j * n + i] = 0;
  return { re, im };
}

function run({ seed, region }: Job) {
  const field = ripples(seed);

  if (!region) {
    const start = limit(field, BASE);
    fft2d(start.re, start.im, FIELD, 1);
    postMessage({ type: 'field', field: start.re }, { transfer: [start.re.buffer] });
  }

  const shifts = [1, 2, 4].slice(0, region ? 3 : 1).map((split) => {
    const part = limit(field, BASE * split);
    displacement(part.re, part.im, FIELD, 1);
    return part;
  });

  const px: number[] = [];
  const py: number[] = [];
  const pu: number[] = [];
  const pv: number[] = [];
  const level: number[] = [];
  const border: Region | null = region && { ...region, a: region.a + 0.03, b: region.b + 0.03 };
  for (let j = 0; j < BASE; j++) {
    for (let i = 0; i < BASE; i++) {
      const cx = (i + 0.5) / BASE;
      const cy = (j + 0.5) / BASE;
      const l = region && inRegion(region, cx, cy) ? 2 : border && inRegion(border, cx, cy) ? 1 : 0;
      const split = 1 << l;
      for (let s = 0; s < split * split; s++) {
        const qx = (i + ((s % split) + 0.5) / split) / BASE;
        const qy = (j + (Math.floor(s / split) + 0.5) / split) / BASE;
        const u = sample(shifts[l].re, FIELD, qx, qy);
        const v = sample(shifts[l].im, FIELD, qx, qy);
        px.push(wrap(qx + A0 * u));
        py.push(wrap(qy + A0 * v));
        pu.push(u);
        pv.push(v);
        level.push(l);
      }
    }
  }

  const n = px.length;
  const x = Float32Array.from(px);
  const y = Float32Array.from(py);
  const u = Float32Array.from(pu);
  const v = Float32Array.from(pv);
  const levels = Uint8Array.from(level);
  const mesh = region ? FIELD : FIELD / 2;
  const cells = mesh * mesh;
  const mass = [0, 1, 2].map((l) => cells / (BASE * BASE * 4 ** l));
  const re = new Float32Array(cells);
  const im = new Float32Array(cells);
  postMessage({ type: 'particles', levels });

  const post = (step: number) => {
    const at = new Uint16Array(n * 2);
    for (let p = 0; p < n; p++) {
      at[2 * p] = x[p] * 65536;
      at[2 * p + 1] = y[p] * 65536;
    }
    postMessage({ type: 'frame', step, at }, { transfer: [at.buffer] });
  };

  post(0);
  const da = (1 - A0) / STEPS;
  for (let step = 1; step <= STEPS; step++) {
    const a = A0 + (step - 0.5) * da;
    re.fill(0);
    im.fill(0);
    for (let p = 0; p < n; p++) {
      x[p] = wrap(x[p] + (u[p] * da) / 2);
      y[p] = wrap(y[p] + (v[p] * da) / 2);
      const gx = x[p] * mesh;
      const gy = y[p] * mesh;
      const i = Math.min(mesh - 1, gx | 0);
      const j = Math.min(mesh - 1, gy | 0);
      const fx = gx - i;
      const fy = gy - j;
      const i1 = (i + 1) % mesh;
      const j0 = j * mesh;
      const j1 = ((j + 1) % mesh) * mesh;
      const m = mass[levels[p]];
      re[j0 + i] += (1 - fx) * (1 - fy) * m;
      re[j0 + i1] += fx * (1 - fy) * m;
      re[j1 + i] += (1 - fx) * fy * m;
      re[j1 + i1] += fx * fy * m;
    }
    fft2d(re, im, mesh, -1);
    displacement(re, im, mesh, 1 / (cells * a));
    const k = (1.5 * da) / a;
    for (let p = 0; p < n; p++) {
      u[p] = (u[p] * (1 - k / 2) + k * sample(re, mesh, x[p], y[p])) / (1 + k / 2);
      v[p] = (v[p] * (1 - k / 2) + k * sample(im, mesh, x[p], y[p])) / (1 + k / 2);
      x[p] = wrap(x[p] + (u[p] * da) / 2);
      y[p] = wrap(y[p] + (v[p] * da) / 2);
    }
    post(step);
  }
}

addEventListener('message', ({ data }: MessageEvent<Job>) => run(data));
