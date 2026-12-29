import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { CopyButton } from '@/components/copy-button';
import { HaloAtlas } from '@/components/halo-atlas';
import { Walkthrough } from '@/components/walkthrough';
import { Hero } from '@/components/hero';
import { HaloResults } from '@/components/halo-results';
import { resultMaths, resultText } from '@/components/results-maths';
import { walkthroughText } from '@/components/walkthrough-text';
import citations from '@/content/citations.json';
import { people } from '@/lib/people';
import { paperUrl, slackUrl } from '@/lib/shared';
import { Tex, tex } from '@/lib/tex';

const levels = [
  { lx: 11, particles: '2,048³', mass: String.raw`1.53\times10^{7}` },
  { lx: 12, particles: '4,096³', mass: String.raw`1.91\times10^{6}` },
  { lx: 13, particles: '8,192³', mass: String.raw`2.39\times10^{5}` },
  { lx: 14, particles: '16,384³', mass: String.raw`2.99\times10^{4}` },
];

const guides = [
  {
    href: '/docs/data',
    title: 'Available data',
    text: 'What exists, halo names, folder structure and the snapshot-redshift key.',
  },
  {
    href: '/docs/usage/getting-started',
    title: 'Analyzing data',
    text: 'Load catalogues, trees and particles in Python.',
  },
  {
    href: '/docs/technical/basic-approach',
    title: 'Methods',
    text: 'Volume, resolution, initial conditions and halo selection.',
  },
];

const bibtex = `@article{Griffen_2016,
  title = {The Caterpillar Project: A Large Suite of Milky Way Sized Halos},
  author = {Griffen, Brendan F. and Ji, Alexander P. and Dooley, Gregory A. and G{\\'o}mez, Facundo A. and Vogelsberger, Mark and O'Shea, Brian W. and Frebel, Anna},
  journal = {The Astrophysical Journal},
  volume = {818},
  number = {1},
  pages = {10},
  year = {2016},
  doi = {10.3847/0004-637X/818/1/10}
}`;

const byYear = Object.entries(
  citations.papers.reduce<Record<string, number>>((count, { year }) => {
    count[year] = (count[year] ?? 0) + 1;
    return count;
  }, {}),
);
const busiest = Math.max(...byYear.map(([, count]) => count));

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function HomePage() {
  return (
    <>
      <Hero>
        <h1>The Caterpillar Project</h1>
        <p className="lead">
          High-resolution zoom-in simulations of 24 Milky Way-mass dark matter halos, for studying the
          assembly of the Galaxy and its satellites in <Tex>{String.raw`\Lambda{\rm CDM}`}</Tex>.
        </p>
        <div className="actions">
          <Link href="/docs" className="button">
            Documentation
          </Link>
          <Link href="/method">Method</Link>
          <Link href="/results">Results</Link>
          <a href={paperUrl}>Griffen et al. (2016)</a>
        </div>
      </Hero>
      <figure className="hero-note">
        <figcaption>
          <b>Figure 1.</b> Assembly of a Milky Way-mass halo in its large-scale environment. This is
          a low-resolution simulation made for this page, with the same large-scale phases as the
          project&apos;s parent volume. Drag to rotate.
        </figcaption>
      </figure>

      <section>
        <header>
          <h2>The halos</h2>
          <p>
            Hosts were selected by mass and isolation from a parent volume of side{' '}
            <Tex>{String.raw`100\,h^{-1}\,{\rm Mpc}`}</Tex>, then re-simulated individually. With only
            a weak constraint on recent major mergers, the sample spans a wide range of assembly
            histories.
          </p>
        </header>
        <figure>
          <HaloAtlas maths={{ mvir: tex(String.raw`M_{\rm vir}`), rvir: tex(String.raw`R_{\rm vir}`), zform: tex(String.raw`z_{\rm form}`), unit: tex(String.raw`\times10^{12}\,{\rm M}_\odot`) }} />
          <figcaption>
            <b>Figure 2.</b> The first 24 Caterpillar halos at <i>z</i> = 0, with their positions in
            the parent volume. Circles mark <Tex>{String.raw`R_{\rm vir}`}</Tex>. Values are for the
            LX14 runs in <a href={paperUrl}>Griffen et al. (2016)</a>. The formation redshift{' '}
            <Tex>{String.raw`z_{\rm form}`}</Tex> is that at which the main progenitor had half its
            present mass.
          </figcaption>
        </figure>
      </section>

      <section id="method">
        <header>
          <h2>How the simulations were made</h2>
          <p>
            Each host was re-simulated with the zoom-in technique: its Lagrangian volume is sampled at
            high mass resolution, while the rest of the box is kept at lower resolution to preserve
            the large-scale tidal field.{' '}
            <Link href="/method">Explore the method in 3D</Link>
          </p>
        </header>
        <figure>
          <Walkthrough text={walkthroughText} />
          <figcaption>
            <b>Figure 3.</b> A two-dimensional particle-mesh illustration of the zoom-in technique,
            computed in the browser from <Tex>z=24</Tex>. It is schematic: particle numbers and
            force resolution are far below those of the project. Values in the text are from{' '}
            <a href={paperUrl}>Griffen et al. (2016)</a>.
          </figcaption>
        </figure>
      </section>

      <section>
        <header>
          <h2>Resolution</h2>
          <p>
            Each host was run at successive refinement levels, each increasing the mass resolution by
            a factor of 8. Density profiles are converged to{' '}
            <Tex>{String.raw`\sim0.2\%`}</Tex> of <Tex>{String.raw`R_{\rm vir}`}</Tex>, and subhalo
            velocity functions to{' '}
            <Tex>{String.raw`V_{\rm max}\sim4\ {\rm km\,s^{-1}}`}</Tex> at LX14.{' '}
            <Link href="/docs/technical/zooming-in">More on the zoom-in runs</Link>
          </p>
        </header>
        <figure>
          <ol className="levels">
            {levels.map(({ lx, particles, mass }) => (
              <li key={lx}>
                <Image
                  src={`/img/docs/Cat1_LX${lx}.jpg`}
                  alt={`Projected dark matter density of Cat-1 at an effective resolution of ${particles}`}
                  width={387}
                  height={400}
                  unoptimized
                />
                <b>
                  LX{lx}: <Tex>{`${2 ** lx}^3`}</Tex>
                </b>
                <span>
                  <Tex>{String.raw`m_{\rm p} = ${mass}\,{\rm M}_\odot`}</Tex>
                </span>
              </li>
            ))}
          </ol>
          <figcaption>
            <b>Figure 4.</b> Projected dark matter density of Cat-1 at <Tex>z=0</Tex> for effective
            resolutions LX11 to LX14.
          </figcaption>
        </figure>
      </section>

      <section id="results">
        <header>
          <h2>Structure and substructure</h2>
          <p>
            The hosts follow the concentration–mass relation of the parent volume, and their subhalo
            mass functions scale as{' '}
            <Tex>{String.raw`{\rm d}N/{\rm d}M \propto M^{-1.88\pm0.10}`}</Tex>. Point at a halo to mark
            it in both figures.{' '}
            <Link href="/results">See all the interactive figures</Link>
          </p>
        </header>
        <HaloResults show={['cm', 'shmf']} from={5} text={resultText} maths={resultMaths} />
      </section>

      <section>
        <header>
          <h2>Evolution</h2>
          <p>
            Each LX14 run has 320 snapshots, spaced by <Tex>{String.raw`\sim5\,{\rm Myr}`}</Tex> to{' '}
            <Tex>z=6</Tex> and by <Tex>{String.raw`\sim50\,{\rm Myr}`}</Tex> from then to{' '}
            <Tex>z=0</Tex>, enough to follow the orbits and disruption of low-mass satellites.
          </p>
        </header>
        <figure>
          <iframe
            src="https://www.youtube-nocookie.com/embed/ekLyLfB51Vw?rel=0"
            title="Evolution of a Milky Way sized halo (Caterpillar Project)"
            loading="lazy"
            allow="encrypted-media; picture-in-picture; fullscreen"
          />
          <figcaption>
            <b>Figure 7.</b> Assembly of a Milky Way-mass halo in the Caterpillar simulations.
          </figcaption>
        </figure>
      </section>

      <section>
        <header>
          <h2>Using the data</h2>
          <p>
            The data is available by request to{' '}
            <a href="http://www.alexji.com/">Alexander Ji</a>.
          </p>
        </header>
        <ul className="guides">
          {guides.map(({ href, title, text }) => (
            <li key={href}>
              <Link href={href}>{title}</Link>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <header>
          <h2>Research</h2>
          <p>
            {citations.papers.length} papers cite the project, on subjects including dwarf galaxies,
            dark matter and the first stars. <Link href="/citations">See all citing papers</Link>
          </p>
        </header>
        <figure>
          <ol className="chart" aria-label="Papers citing Caterpillar each year">
            {byYear.map(([year, count]) => (
              <li key={year}>
                <span>{count}</span>
                <i style={{ '--share': count / busiest } as CSSProperties} />
                <span>{year}</span>
              </li>
            ))}
          </ol>
          <figcaption>
            <b>Figure 8.</b> Papers citing Caterpillar each year, from OpenAlex. Updated weekly.
          </figcaption>
        </figure>
      </section>

      <section id="people">
        <header>
          <h2>People</h2>
        </header>
        <ul className="people">
          {people.map((person) => (
            <li key={person.name}>
              <Image src={`/img/people/${person.image}`} alt="" width={64} height={64} />
              <div>
                {person.url ? <a href={person.url}>{person.name}</a> : <span>{person.name}</span>}
                <p>{person.role}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section id="contact" className="contact">
        <div>
          <h2>Contact</h2>
          <p>
            <a href={slackUrl}>Slack</a> is the quickest way to reach the team. You can also{' '}
            <Link href="/contact">write to the project lead</Link>.
          </p>
        </div>
        <div>
          <h2>Citation</h2>
          <p>
            Griffen, B. F., Ji, A. P., Dooley, G. A., Gómez, F. A., Vogelsberger, M., O&apos;Shea,
            B. W. &amp; Frebel, A. (2016). The Caterpillar Project: A Large Suite of Milky Way Sized
            Halos. <em>The Astrophysical Journal</em>, 818, 10.{' '}
            <a href={paperUrl}>doi:10.3847/0004-637X/818/1/10</a>
          </p>
          <CopyButton text={bibtex}>Copy BibTeX</CopyButton>
        </div>
      </section>
    </>
  );
}
