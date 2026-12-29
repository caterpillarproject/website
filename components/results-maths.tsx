import type { ReactNode } from 'react';
import { Tex, texAll } from '@/lib/tex';
import type { Figure } from './halo-results';

const paperFigure = (n: string) => `From fig. ${n} of Griffen et al. 2016.`;

/** Labels for the figures, typeset on the server. */
export const resultMaths = texAll({
  mvir: String.raw`M_{\rm vir}\,(10^{12}\,{\rm M}_\odot)`,
  rvir: String.raw`R_{\rm vir}\,({\rm kpc})`,
  c: 'c',
  vmax: String.raw`V_{\rm max}\,({\rm km\,s^{-1}})`,
  zform: String.raw`z_{\rm form}`,
  zlmm: String.raw`z_{\rm LMM}`,
  fsub: String.raw`f_{\rm sub}`,
  alpha: String.raw`\alpha`,
  logMvir: String.raw`\log_{10}\,(M_{\rm vir}/{\rm M}_\odot)`,
  logC: String.raw`\log_{10} c`,
  a: String.raw`a`,
  mvirSun: String.raw`M_{\rm vir}\,({\rm M}_\odot)`,
  mNormal: String.raw`M_{\rm vir}(a)/M_{\rm vir}(z=0)`,
  mMean: String.raw`M_{\rm vir}/\bar{M}_{\rm vir}`,
  r: String.raw`r\,({\rm kpc})`,
  r2rho: String.raw`r^2\rho\,({\rm M}_\odot\,{\rm kpc}^{-1})`,
  dlnrho: String.raw`\delta\ln\rho`,
  vmaxAxis: String.raw`V_{\rm max}\,({\rm km\,s^{-1}})`,
  vinfall: String.raw`V_{\rm max}^{\rm infall}\,({\rm km\,s^{-1}})`,
  nvmax: String.raw`N(>V_{\rm max})`,
  ninfall: String.raw`N(>V_{\rm max}^{\rm infall})`,
  msub: String.raw`M_{\rm sub}\,({\rm M}_\odot)`,
  dndm: String.raw`{\rm d}N/{\rm d}M_{\rm sub}\,({\rm M}_\odot^{-1})`,
  m2dndm: String.raw`M_{\rm sub}^2\,{\rm d}N/{\rm d}M_{\rm sub}\,({\rm M}_\odot)`,
  rRvir: String.raw`r/R_{\rm vir}`,
  fsubr: String.raw`f_{\rm sub}(<r)`,
  nr: String.raw`n(r)/\langle n\rangle`,
  vVvir: String.raw`V_{\rm max}/V_{\rm vir}`,
});
export type ResultMaths = typeof resultMaths;

export const resultText: Record<Figure, { title: string; caption: ReactNode }> = {
  cm: {
    title: 'Concentration–mass relation',
    caption: (
      <>
        Concentration <Tex>{String.raw`c \equiv R_{\rm vir}/R_{\rm s}`}</Tex> against virial mass at{' '}
        <Tex>z=0</Tex> for the 24 LX14 hosts. The line is a fit to relaxed halos in the parent volume
        and the band is their <Tex>{String.raw`1\sigma`}</Tex> dispersion. Cat-7, at{' '}
        <Tex>{String.raw`c=1.76`}</Tex>, is undergoing a major merger, so its concentration is not
        meaningful.{' '}
        {paperFigure('6')}
      </>
    ),
  },
  mah: {
    title: 'Mass accretion histories',
    caption: (
      <>
        <Tex>{String.raw`M_{\rm vir}`}</Tex> of the main progenitor against expansion factor, with
        redshift along the top. Normalized histories exceed unity where another halo passes through
        the host and briefly adds to its mass.{' '}
        {paperFigure('9')}
      </>
    ),
  },
  profile: {
    title: 'Density profiles',
    caption: (
      <>
        Spherically averaged profiles. Curves are drawn faint inside the convergence radius of Power
        et al. (2003). Residuals are relative to the best-fitting Einasto profile,{' '}
        <Tex>
          {String.raw`\ln(\rho/\rho_{-2}) = -(2/\alpha)\left[(r/r_{-2})^{\alpha}-1\right]`}
        </Tex>
        ; excluding Cat-7, <Tex>{String.raw`\langle\alpha\rangle = 0.169 \pm 0.023`}</Tex>.{' '}
        {paperFigure('10')}
      </>
    ),
  },
  vmax: {
    title: 'Subhalo velocity function',
    caption: (
      <>
        Cumulative abundance of subhalos by maximum circular velocity, at <Tex>z=0</Tex> or when they
        first crossed the host&apos;s virial radius. The suite is complete to{' '}
        <Tex>{String.raw`V_{\rm max}\sim 4\ {\rm km\,s^{-1}}`}</Tex>. Aq-A-2 is from Springel et al.
        (2008).{' '}
        {paperFigure('11a')}
      </>
    ),
  },
  shmf: {
    title: 'Subhalo mass function',
    caption: (
      <>
        Differential abundance by bound mass. The published fit is{' '}
        <Tex>{String.raw`{\rm d}N/{\rm d}M \propto M^{-1.88\pm0.10}`}</Tex>, slightly shallower than
        Aquarius (<Tex>{String.raw`-1.90`}</Tex>). At fixed host mass, more concentrated hosts hold
        fewer subhalos. The mass-weighted panel is the same data multiplied by{' '}
        <Tex>{String.raw`M_{\rm sub}^2`}</Tex>. Gaps are empty bins.{' '}
        {paperFigure('11b')}
      </>
    ),
  },
  fraction: {
    title: 'Enclosed subhalo mass fraction',
    caption: (
      <>
        Fraction of the mass within <Tex>r</Tex> that is bound in subhalos. The scatter grows towards
        the center, where disruption is ongoing. Values at{' '}
        <Tex>{String.raw`r=R_{\rm vir}`}</Tex> are slightly lower than{' '}
        <Tex>{String.raw`f_{\rm sub}`}</Tex> in the table below, as in the paper.{' '}
        {paperFigure('11c')}
      </>
    ),
  },
  number: {
    title: 'Subhalo radial distribution',
    caption: (
      <>
        Number density of subhalos relative to the mean within{' '}
        <Tex>{String.raw`R_{\rm vir}`}</Tex>. The profiles are self-similar outside the inner{' '}
        <Tex>{String.raw`0.1\,R_{\rm vir}`}</Tex>.{' '}
        {paperFigure('11d')}
      </>
    ),
  },
  convergence: {
    title: 'Convergence of the velocity function',
    caption: (
      <>
        Subhalo velocity function of Cat-9 at four resolutions, scaled by the host&apos;s virial
        velocity. Each level increases the mass resolution by a factor of 8. At LX14 it is converged
        to <Tex>{String.raw`\sim 4\ {\rm km\,s^{-1}}`}</Tex>.{' '}
        {paperFigure('14b')}
      </>
    ),
  },
};
