import type { Metadata } from 'next';
import Link from 'next/link';
import { MethodExplorer } from '@/components/method-explorer';
import { methodMaths, methodText } from '@/components/method-text';
import { paperUrl } from '@/lib/shared';
import { Tex } from '@/lib/tex';

export const metadata: Metadata = {
  title: 'Method',
  description:
    'The Caterpillar zoom-in method in 3D: parent volume, host selection, Lagrangian volumes, mass refinement and contamination.',
  alternates: { canonical: '/method' },
};

export default function MethodPage() {
  return (
    <>
      <div className="method-title">
        <h1>From parent volume to zoom-in halos</h1>
        <p>
          How hosts were selected from a <Tex>{String.raw`100\,h^{-1}\,{\rm Mpc}`}</Tex> parent
          simulation, their Lagrangian volumes traced and refined, and each one re-simulated at up to{' '}
          <Tex>{String.raw`4096\times`}</Tex> higher mass resolution.
        </p>
      </div>
      <MethodExplorer text={methodText} maths={methodMaths} />
      <section className="method-notes">
        <h2>About this view</h2>
        <div>
          <p>
            The view uses collisionless simulations made for this page, not the project&apos;s own
            runs. The parent has <Tex>{String.raw`256^3`}</Tex> particles rather than{' '}
            <Tex>{String.raw`1024^3`}</Tex>, but the same large-scale phases, so the same hosts form at
            nearly the same positions. About 110,000 of the particles are drawn.
          </p>
          <p>
            Cat-1, Cat-3 and Cat-12 were then re-simulated at up to 512 times higher mass resolution.
            The added small-scale modes are a new random realization, so individual subhalos differ
            from those in the published runs. Quoted properties of the project&apos;s halos are from{' '}
            <a href={paperUrl}>Griffen et al. (2016)</a>. The project tested ellipsoids, cuboids and
            convex hulls; the sphere is included only for comparison.
          </p>
          <p>
            <Link href="/docs/technical/basic-approach">Read the technical documentation</Link>
          </p>
        </div>
      </section>
    </>
  );
}
