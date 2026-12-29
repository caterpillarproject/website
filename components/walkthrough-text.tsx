import { Fragment, type ReactNode } from 'react';
import { Tex } from '@/lib/tex';

const r = String.raw;

/** The seven steps of the zoom-in method. Values are from Griffen et al. (2016) and the project's parameter files. */
export const walkthroughText: ReactNode[] = [
  <Fragment key="6">
    <p>
      The parent volume is a periodic box of side <Tex>{r`100\,h^{-1}\,{\rm Mpc}`}</Tex> sampled with{' '}
      <Tex>{r`1024^3`}</Tex> particles. MUSIC (Hahn &amp; Abel 2011) generated the initial conditions
      at <Tex>{r`z=127`}</Tex> with first-order Lagrangian perturbation theory and a Planck{' '}
      <Tex>{r`\Lambda{\rm CDM}`}</Tex> cosmology.
    </p>
    <p>
      The panel shows the linear density contrast <Tex>{r`\delta(\mathbf{x})`}</Tex>, with its
      amplitude exaggerated.
    </p>
  </Fragment>,
  <p key="1">
    Overdensities collapse and merge hierarchically into filaments and halos. With{' '}
    <Tex>{r`m_{\rm p} = 1.22\times10^{8}\,{\rm M}_\odot`}</Tex>, a host of{' '}
    <Tex>{r`M_{\rm vir}\sim10^{12}\,{\rm M}_\odot`}</Tex> contains <Tex>{r`\sim10^4`}</Tex>{' '}
    particles: enough to select it and define its Lagrangian volume, but not to resolve its
    substructure.
  </p>,
  <Fragment key="7">
    <p>
      The parent volume holds 6,564 halos with{' '}
      <Tex>{r`0.7 \le M_{\rm vir}/10^{12}\,{\rm M}_\odot \le 3`}</Tex>. Candidates have no neighbor of{' '}
      <Tex>{r`M_{\rm vir} \ge 7\times10^{13}\,{\rm M}_\odot`}</Tex> within 7 Mpc, and none of{' '}
      <Tex>{r`M_{\rm vir} \ge 0.5\,M_{\rm host}`}</Tex> within 2.8 Mpc. This leaves 2,122. Hosts with
      a major (1:3) merger since <Tex>{r`z=0.05`}</Tex> are also excluded.
    </p>
    <p>Pink circles satisfy an analogous isolation criterion here. Select one to re-simulate.</p>
  </Fragment>,
  <p key="2">
    Particles within 4 or 5 <Tex>{r`R_{\rm vir}`}</Tex> of the host at <Tex>{r`z=0`}</Tex> are traced
    back to <Tex>{r`z=127`}</Tex>, where they define its Lagrangian volume. Eleven enclosing
    geometries were compared in 264 low-resolution test runs. The best compromise between cost and
    contamination was typically an expanded ellipsoid, as drawn here.
  </p>,
  <p key="3">
    The enclosed volume is resampled at higher mass resolution, with the additional small-scale power
    this allows. Outside it, coarser particles preserve the large-scale tidal field. At LX14 each
    parent particle is replaced by <Tex>{r`8^4 = 4096`}</Tex> of{' '}
    <Tex>{r`m_{\rm p} = 2.99\times10^{4}\,{\rm M}_\odot`}</Tex>; in this two-dimensional example the
    factor is <Tex>{r`4^2 = 16`}</Tex>.
  </p>,
  <p key="4">
    The refined initial conditions are evolved to <Tex>{r`z=0`}</Tex> with P-Gadget3 and Gadget4. The
    same host forms, now with resolved substructure. At LX14 the Plummer-equivalent softening is{' '}
    <Tex>{r`\epsilon = 76\,h^{-1}\,{\rm pc}`}</Tex>, and each host took{' '}
    <Tex>{r`(1.5\text{--}3)\times10^{5}`}</Tex> CPU hours on Stampede. Switch between the two runs to
    compare them.
  </p>,
  <p key="5">
    Each LX14 run has 320 snapshots. Halos are identified in phase space with ROCKSTAR, modified to unbind
    particles iteratively, and linked with Consistent-Trees. Halos need at least 20 self-bound
    particles, which gives <Tex>{r`\sim2\times10^{4}`}</Tex> subhalos per host. The circles here
    come from a simpler, spherical-overdensity style finder.
  </p>,
];
