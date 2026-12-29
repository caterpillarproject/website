Particle positions for the method page. Counts and scale factors are in content/method.json.
volume.bin  parent volume, 6 moments x 48^3 particles x 3 (uint16, fraction of the 100 Mpc/h box x 65536)
halos.bin   2,550 candidate halos, heaviest first: x, y, z, radius (float32, Mpc/h)
cat-N.bin   parent particles near halo N, 6 moments x count x 3 (int16, kpc/h from the halo today)
run-N.bin   halo N run again, 12 moments x (4 levels + heavy particles) x 3 (int16, half kpc/h)
wall-A.webp density ripples in the starting box, on the plane at right angles to axis A
