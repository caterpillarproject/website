export interface Halo {
  id: number;
  /** Virial mass in 10^12 solar masses. */
  mass: number;
  /** Virial radius in kpc. */
  radius: number;
  /** Redshift at which the halo had half its present mass. */
  halfMass: number;
  /** Position in the image of the parent volume, as a percentage from the top left. */
  x: number;
  y: number;
}

// Mass, radius and half-mass redshift: LX14 rows of the halo table in Griffen et al. (2016).
// Positions: squares in public/img/halos/parent-volume.jpg, matched to halos by the colours of Figure 6.
const rows = [
  [1, 1.559, 306.378, 0.894, 849, 633],
  [2, 1.791, 320.907, 0.742, 179, 735],
  [3, 1.354, 292.3, 0.802, 835, 656],
  [4, 1.424, 297.295, 0.936, 261, 164],
  [5, 1.309, 289.079, 0.564, 376, 800],
  [6, 1.363, 292.946, 1.161, 345, 768],
  [7, 1.092, 272.099, 0.07, 178, 798],
  [8, 1.702, 315.466, 1.516, 719, 881],
  [9, 1.322, 289.987, 1.255, 546, 101],
  [10, 1.323, 290.119, 1.644, 321, 939],
  [11, 1.179, 279.187, 1.059, 888, 626],
  [12, 1.763, 319.209, 1.336, 605, 475],
  [13, 1.164, 277.938, 1.161, 807, 703],
  [14, 0.75, 240.119, 1.144, 580, 642],
  [15, 1.505, 302.787, 1.144, 702, 458],
  [16, 0.982, 262.608, 1.315, 440, 284],
  [17, 1.319, 289.8, 1.846, 203, 372],
  [18, 1.407, 296.099, 0.493, 703, 801],
  [19, 1.174, 278.77, 1.541, 131, 744],
  [20, 0.763, 241.484, 1.492, 231, 852],
  [21, 1.881, 326.206, 1.126, 624, 791],
  [22, 1.495, 302.116, 0.841, 538, 147],
  [23, 1.607, 309.524, 1.161, 108, 654],
  [24, 1.334, 290.866, 1.144, 719, 451],
];

export const halos: Halo[] = rows.map(([id, mass, radius, halfMass, x, y]) => ({
  id,
  mass,
  radius,
  halfMass,
  x: (x / 1008) * 100,
  y: (y / 1041) * 100,
}));
