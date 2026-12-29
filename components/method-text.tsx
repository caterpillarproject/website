import type { ReactNode } from 'react';
import method from '@/content/method.json';
import { halos } from '@/lib/halos';
import { Tex, texAll } from '@/lib/tex';
import type { Step } from './method-explorer';

const r = String.raw;
const host = (i: number) =>
  r`${halos[method.follow[i].id - 1].mass.toFixed(2)}\times10^{12}\,{\rm M}_\odot`;

/** Symbols and values in the panels, typeset on the server. */
export const methodMaths = texAll({
  omegaM: r`\Omega_{\rm m}`,
  omegaL: r`\Omega_\Lambda`,
  omegaB: r`\Omega_{\rm b}`,
  h: 'h',
  sigma8: r`\sigma_8`,
  ns: r`n_{\rm s}`,
  side: r`100\,h^{-1}\,{\rm Mpc}`,
  parentCount: r`1024^3`,
  parentMass: r`1.22\times10^{8}\,{\rm M}_\odot`,
  parentSoftening: r`904\,h^{-1}\,{\rm pc}`,
  start: r`z=127`,
  mvir: r`M_{\rm vir}`,
  mvir0: host(0),
  mvir1: host(1),
  mvir2: host(2),
  rvir: r`R_{\rm vir}`,
  zform: r`z_{\rm form}`,
  volume: r`V\,({\rm Mpc}^3)`,
  // particle masses of the runs made for this page: 256^3 in the same box, then 8 times less each level
  mass0: r`7.8\times10^{9}\,{\rm M}_\odot`,
  mass1: r`9.8\times10^{8}\,{\rm M}_\odot`,
  mass2: r`1.2\times10^{8}\,{\rm M}_\odot`,
  mass3: r`1.5\times10^{7}\,{\rm M}_\odot`,
  rres: r`R_{\rm res}`,
});
export type MethodMaths = typeof methodMaths;

export const methodText: Record<Step | 'extra' | 'accept', ReactNode> = {
  start: (
    <>
      <p>
        The initial conditions are a Gaussian random field with an Eisenstein–Hu transfer function
        and the Planck cosmology below. MUSIC displaces particles from a uniform grid at{' '}
        <Tex>{r`z=127`}</Tex> using first-order Lagrangian perturbation theory (the Zel&apos;dovich
        approximation).
      </p>
      <p>Displacements are exaggerated by a factor of 14.</p>
    </>
  ),
  run: (
    <p>
      The parent volume is evolved to <Tex>{r`z=0`}</Tex>. Overdensities collapse and merge
      hierarchically, forming the cosmic web. A host of{' '}
      <Tex>{r`M_{\rm vir}\sim10^{12}\,{\rm M}_\odot`}</Tex> contains <Tex>{r`\sim10^{4}`}</Tex>{' '}
      particles.
    </p>
  ),
  find: (
    <>
      <p>
        ROCKSTAR identifies halos at <Tex>{r`z=0`}</Tex>. Rings mark the isolated candidates with{' '}
        <Tex>{r`0.7 \le M_{\rm vir}/10^{12}\,{\rm M}_\odot \le 3`}</Tex>, in order of decreasing
        mass. Pink rings mark the first 24 hosts selected for re-simulation.
      </p>
      <p>Select a host to follow.</p>
    </>
  ),
  trace: (
    <p>
      Particles within 4 or 5 <Tex>{r`R_{\rm vir}`}</Tex> of the host at <Tex>{r`z=0`}</Tex> are
      traced to the initial conditions, where they define its Lagrangian volume. An enclosing
      geometry sets the region to refine: a smaller volume costs less, but risks contamination.
    </p>
  ),
  refine: (
    <p>
      Within the enclosing geometry, each refinement level increases the mass resolution by a factor
      of 8 and extends the initial power spectrum to smaller scales. Outside it, low-resolution
      particles sample the large-scale tidal field.
    </p>
  ),
  extra: (
    <p>
      The project&apos;s LX14 runs have <Tex>{r`m_{\rm p}=2.99\times10^{4}\,{\rm M}_\odot`}</Tex>, or{' '}
      <Tex>{r`8^4=4096`}</Tex> particles for each one in the parent.
    </p>
  ),
  rerun: (
    <p>
      The refined initial conditions are evolved to <Tex>{r`z=0`}</Tex>. The host collapses as in the
      parent volume, and lower-mass subhalos are resolved as the particle mass decreases.
    </p>
  ),
  clean: (
    <p>
      Low-resolution particles (blue) can mix into the refined region as the host assembles. The
      green sphere marks <Tex>{r`R_{\rm res}`}</Tex>, the distance from the host to the nearest one at{' '}
      <Tex>{r`z=0`}</Tex>. If they contribute more than <Tex>{r`\sim2\%`}</Tex> of the host mass, its
      profile, shape and spin can be biased.
    </p>
  ),
  accept: (
    <p>
      The project required <Tex>{r`R_{\rm res}\gtrsim1\,h^{-1}\,{\rm Mpc}`}</Tex> at LX11, aiming for{' '}
      <Tex>{r`\sim1\,{\rm Mpc}`}</Tex> at the highest resolution. The mean at LX14 is{' '}
      <Tex>{r`1.4\pm0.4\,{\rm Mpc}`}</Tex>.
    </p>
  ),
};
