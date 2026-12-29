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
            The particles come from a small simulation made for this page. It starts from the same
            pattern of density ripples as the project&apos;s parent run, so the same halos form in
            almost the same places. It uses 256<sup>3</sup> particles instead of 1,024<sup>3</sup>,
            a simpler gravity solver, and starts at redshift 63 instead of 127. The volume shows
            40,000 of its 17 million particles.
          </p>
          <p>
            The project tested ellipsoids, boxes and convex hulls at several sizes. The sphere is
            here only for comparison. Region shapes and the dashed contamination circle are measured from that small run, so
            they differ from the project&apos;s own. Halo properties, resolution levels and the clear
            distances for LX11 to LX14 are from <a href={paperUrl}>Griffen et al. (2016)</a>. In the
            real runs, resolution falls in steps between the region and the parent, not all at once.
          </p>
          <p>
            <Link href="/docs/technical/basic-approach">Read the technical documentation</Link>
          </p>
        </div>
      </section>
    </>
  );
}
