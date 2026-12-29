import { fft1d, random } from './fft';

// A two-dimensional particle-mesh gravity simulation in a periodic box.
// Starts from a Gaussian random field using the Zel'dovich approximation, then
// integrates particles in an Einstein-de Sitter background, with the expansion
// factor a as the time variable. Posts one 8-bit density image per step.
const W = 512;
const H = 256;
const STEPS = 72;
const A0 = 0.04;
const IMG_W = 1024;
const IMG_H = 512;

function fft2d(re: Float32Array, im: Float32Array, sign: number) {
  for (let y = 0; y < H; y++) fft1d(re, im, y * W, 1, W, sign);
  for (let x = 0; x < W; x++) fft1d(re, im, x, W, H, sign);
}

const waveX = (i: number) => (2 * Math.PI * (i <= W / 2 ? i : i - W)) / W;
const waveY = (j: number) => (2 * Math.PI * (j <= H / 2 ? j : j - H)) / H;

/** Turns a density field (in Fourier space) into the displacement that gathers it, x in re and y in im. */
function displacement(re: Float32Array, im: Float32Array, scale: number) {
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const p = j * W + i;
      const kx = i === W / 2 ? 0 : waveX(i);
      const ky = j === H / 2 ? 0 : waveY(j);
      const k2 = kx * kx + ky * ky;
      const f = k2 ? scale / k2 : 0;
      const dr = re[p] * f;
      const di = im[p] * f;
      // i*kx*d for x, plus i * (i*ky*d) for y
      re[p] = -kx * di - ky * dr;
      im[p] = kx * dr - ky * di;
    }
  }
  fft2d(re, im, 1);
}

function run(seed: number, perCell: number) {
  const rand = random(seed);
  const cells = W * H;
  const re = new Float32Array(cells);
  const im = new Float32Array(cells);

  for (let p = 0; p < cells; p++)
    re[p] = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  fft2d(re, im, -1);
  let power = 0;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const p = j * W + i;
      const k = Math.hypot(waveX(i), waveY(j));
      const f = k
        ? k ** -0.55 * Math.exp(-((k / 1.1) ** 2)) * (1 - Math.exp(-((k / 0.05) ** 2)))
        : 0;
      re[p] *= f;
      im[p] *= f;
      power += re[p] ** 2 + im[p] ** 2;
    }
  }
  const sigma = 4;
  displacement(re, im, sigma / Math.sqrt(power));

  const nx = W * perCell;
  const ny = H * perCell;
  const n = nx * ny;
  const x = new Float32Array(n);
  const y = new Float32Array(n);
  const u = new Float32Array(n);
  const v = new Float32Array(n);

  const wrap = (value: number, size: number) => {
    // fround: positions are stored as 32-bit floats, which can round up to the box edge
    const w = Math.fround(value - Math.floor(value / size) * size);
    return w >= size ? 0 : w;
  };
  // bilinear weights are shared by reading forces and depositing mass
  const sample = (field: Float32Array, px: number, py: number) => {
    const i = px | 0;
    const j = py | 0;
    const fx = px - i;
    const fy = py - j;
    const i1 = (i + 1) % W;
    const j1 = ((j + 1) % H) * W;
    const j0 = j * W;
    return (
      (field[j0 + i] * (1 - fx) + field[j0 + i1] * fx) * (1 - fy) +
      (field[j1 + i] * (1 - fx) + field[j1 + i1] * fx) * fy
    );
  };

  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const p = j * nx + i;
      // a random offset inside each cell hides the starting grid
      const qx = Math.fround((i + rand() * 0.98) / perCell);
      const qy = Math.fround((j + rand() * 0.98) / perCell);
      u[p] = sample(re, qx, qy);
      v[p] = sample(im, qx, qy);
      x[p] = wrap(qx + A0 * u[p], W);
      y[p] = wrap(qy + A0 * v[p], H);
    }
  }

  const deposit = (out: Float32Array, w: number, h: number, mass: number) => {
    out.fill(0);
    const s = w / W;
    for (let p = 0; p < n; p++) {
      const px = x[p] * s;
      const py = y[p] * s;
      const i = px | 0;
      const j = py | 0;
      const fx = px - i;
      const fy = py - j;
      const i1 = i + 1 === w ? 0 : i + 1;
      const j0 = j * w;
      const j1 = j + 1 === h ? 0 : j0 + w;
      out[j0 + i] += (1 - fx) * (1 - fy) * mass;
      out[j0 + i1] += fx * (1 - fy) * mass;
      out[j1 + i] += (1 - fx) * fy * mass;
      out[j1 + i1] += fx * fy * mass;
    }
  };

  // running-average blur, which gives halos their soft glow
  const blur = (
    from: Float32Array,
    to: Float32Array,
    count: number,
    length: number,
    stride: number,
    gap: number,
  ) => {
    const r = 5;
    for (let line = 0; line < count; line++) {
      const o = line * gap;
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += from[o + ((i + length) % length) * stride];
      for (let i = 0; i < length; i++) {
        to[o + i * stride] = sum / (2 * r + 1);
        sum +=
          from[o + ((i + r + 1) % length) * stride] -
          from[o + ((i - r + length) % length) * stride];
      }
    }
  };

  const picture = new Float32Array(IMG_W * IMG_H);
  const glow = new Float32Array(IMG_W * IMG_H);
  const rows = new Float32Array(IMG_W * IMG_H);
  const pictureMass = (IMG_W * IMG_H) / n;
  const post = (step: number, a: number) => {
    deposit(picture, IMG_W, IMG_H, pictureMass);
    blur(picture, rows, IMG_H, IMG_W, 1, IMG_W);
    blur(rows, glow, IMG_W, IMG_H, IMG_W, 1);
    blur(glow, rows, IMG_H, IMG_W, 1, IMG_W);
    blur(rows, glow, IMG_W, IMG_H, IMG_W, 1);
    const image = new Uint8Array(picture.length);
    // logarithmic, like the density maps in the paper
    for (let p = 0; p < image.length; p++)
      image[p] = Math.min(255, 40 * Math.log2(1 + picture[p] * 0.5 + glow[p]));
    postMessage({ seed, step, steps: STEPS, a, image }, { transfer: [image.buffer] });
  };

  post(0, A0);
  const da = (1 - A0) / STEPS;
  for (let step = 1; step <= STEPS; step++) {
    const a = A0 + (step - 0.5) * da;
    for (let p = 0; p < n; p++) {
      x[p] = wrap(x[p] + (u[p] * da) / 2, W);
      y[p] = wrap(y[p] + (v[p] * da) / 2, H);
    }
    deposit(re, W, H, cells / n);
    im.fill(0);
    fft2d(re, im, -1);
    displacement(re, im, 1 / (cells * a));
    const k = (1.5 * da) / a;
    for (let p = 0; p < n; p++) {
      u[p] = (u[p] * (1 - k / 2) + k * sample(re, x[p], y[p])) / (1 + k / 2);
      v[p] = (v[p] * (1 - k / 2) + k * sample(im, x[p], y[p])) / (1 + k / 2);
      x[p] = wrap(x[p] + (u[p] * da) / 2, W);
      y[p] = wrap(y[p] + (v[p] * da) / 2, H);
    }
    post(step, a + da / 2);
  }
}

addEventListener('message', ({ data }: MessageEvent<{ seed: number; perCell: number }>) =>
  run(data.seed, data.perCell),
);
