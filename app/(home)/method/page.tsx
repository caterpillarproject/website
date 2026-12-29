import type { Metadata } from 'next';
import Link from 'next/link';
import { MethodExplorer } from '@/components/method-explorer';
import { paperUrl } from '@/lib/shared';

export const metadata: Metadata = {
  title: 'Method',
  description:
    'Explore how the Caterpillar simulations were made, from the parent volume to Lagrangian regions, resolution levels and contamination.',
  alternates: { canonical: '/method' },
};

export default function MethodPage() {
  return (
    <>
      <div className="method-title">
        <h1>From one volume to one halo</h1>
        <p>
          How the project found its halos, traced the matter that built them, and simulated each one
          again in far greater detail.
        </p>
      </div>
      <MethodExplorer />
      <section className="method-notes">
        <h2>About this view</h2>
        <div>
          <p>
            The view is drawn from small simulations made for this page. The parent starts from the
            same pattern of density ripples as the project&apos;s own, so the same halos form in
            almost the same places. It uses 256<sup>3</sup> particles instead of 1,024<sup>3</sup>,
            of which about 110,000 are drawn.
          </p>
          <p>
            Cat-1, Cat-3 and Cat-12 were then run again with up to 512 times more particles. These
            show how the method works, not the project&apos;s results: the finer ripples are new, so
            the small clumps differ from the published halos. The numbers for the project&apos;s runs
            are from <a href={paperUrl}>Griffen et al. (2016)</a>. The project tested ellipsoids,
            boxes and convex hulls; the sphere is here only for comparison.
          </p>
          <p>
            <Link href="/docs/technical/basic-approach">Read the technical documentation</Link>
          </p>
        </div>
      </section>
    </>
  );
}
