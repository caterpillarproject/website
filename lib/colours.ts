// the colour scale of the project's density maps: [density, red, green, blue]
const SCALE = [
  [0, 3, 8, 20],
  [45, 5, 32, 62],
  [95, 18, 78, 128],
  [140, 120, 88, 140],
  [180, 222, 100, 145],
  [220, 246, 170, 195],
  [255, 255, 255, 255],
];
/** 256 packed RGBA colours, for writing straight into image data. */
export const COLOURS = Uint32Array.from({ length: 256 }, (_, value) => {
  const next = Math.max(
    1,
    SCALE.findIndex(([stop]) => stop >= value),
  );
  const [from, to] = [SCALE[next - 1], SCALE[next]];
  const t = (value - from[0]) / (to[0] - from[0]);
  const [r, g, b] = [1, 2, 3].map((c) => Math.round(from[c] + (to[c] - from[c]) * t));
  return (255 << 24) | (b << 16) | (g << 8) | r;
});
