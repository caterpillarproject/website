import type { Metadata } from 'next';
import Link from 'next/link';
import { type Figure, HaloResults } from '@/components/halo-results';
import { resultMaths, resultText } from '@/components/results-maths';
import table from '@/content/halo-table.json';
import { Tex } from '@/lib/tex';
import { paperUrl } from '@/lib/shared';

export const metadata: Metadata = {
  title: 'Results',
  description:
    'Interactive figures from Griffen et al. (2016): the concentration–mass relation, accretion histories, density profiles and subhalo mass functions of the 24 Caterpillar halos.',
  alternates: { canonical: '/results' },
};

const figures: Figure[] = [
  'cm',
  'mah',
  'profile',
  'vmax',
  'shmf',
  'fraction',
  'number',
  'convergence',
];

const columns: [string, (halo: (typeof table)[number]) => string][] = [
  [resultMaths.mvir, (h) => h.mvir.toFixed(3)],
  [resultMaths.rvir, (h) => h.rvir.toFixed(1)],
  [resultMaths.c, (h) => h.c.toFixed(2)],
  [resultMaths.vmax, (h) => h.vmax.toFixed(1)],
  [resultMaths.zform, (h) => h.zform.toFixed(3)],
  [resultMaths.zlmm, (h) => h.zlmm.toFixed(3)],
  [resultMaths.fsub, (h) => h.fsub.toFixed(3)],
  [resultMaths.alpha, (h) => h.alpha.toFixed(3)],
];

export default function ResultsPage() {
  return (
    <>
      <div className="method-title">
        <h1>Structure and substructure of the halos</h1>
        <p>
          The main figures of <a href={paperUrl}>Griffen et al. (2016)</a>, for the first 24 hosts at
          LX14, with{' '}
          <Tex>{String.raw`m_{\rm p} = 2.99\times10^{4}\,{\rm M}_\odot`}</Tex>. Point at a
          curve to mark that halo in every figure, or select it to keep it marked.
        </p>
      </div>
      <HaloResults heading="h2" show={figures} text={resultText} maths={resultMaths} />
      <section className="method-notes">
        <h2>Host properties</h2>
        <div>
          <p>
            At <Tex>z=0</Tex>, from Tables 3 and 4 of the paper.{' '}
            <Tex>{String.raw`z_{\rm form}`}</Tex> is the redshift at which the main progenitor had
            half its present mass, <Tex>{String.raw`z_{\rm LMM}`}</Tex> is that of the last major
            (1:3) merger, <Tex>{String.raw`f_{\rm sub}`}</Tex> is the mass fraction in subhalos and{' '}
            <Tex>{String.raw`\alpha`}</Tex> is the Einasto shape parameter. Relaxed hosts follow the
            criteria of Neto et al. (2007).
          </p>
          <div className="host-table" tabIndex={0} role="region" aria-label="Host properties">
            <table>
              <thead>
                <tr>
                  <th scope="col">Halo</th>
                  {columns.map(([label], i) => (
                    <th key={i} scope="col" dangerouslySetInnerHTML={{ __html: label }} />
                  ))}
                  <th scope="col">Relaxed</th>
                </tr>
              </thead>
              <tbody>
                {table.map((halo) => (
                  <tr key={halo.id}>
                    <th scope="row">Cat-{halo.id}</th>
                    {columns.map(([, value], i) => (
                      <td key={i}>{value(halo)}</td>
                    ))}
                    <td>{halo.relaxed ? 'Yes' : 'No'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
      <section className="method-notes">
        <h2>About the data</h2>
        <div>
          <p>
            The curves were read from the paper&apos;s original vector figures, not from the
            simulation outputs, so they are as precise as the published plots. Values read back this
            way agree with the paper&apos;s tables to within 0.005 dex in{' '}
            <Tex>{String.raw`M_{\rm vir}`}</Tex>. For quantitative work, please{' '}
            <Link href="/docs/data">use the halo catalogues</Link> and cite the paper.
          </p>
        </div>
      </section>
    </>
  );
}
