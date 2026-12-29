import type { CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { CopyButton } from '@/components/copy-button';
import { HaloAtlas } from '@/components/halo-atlas';
import { Walkthrough } from '@/components/walkthrough';
import { Universe } from '@/components/universe';
import citations from '@/content/citations.json';
import { people } from '@/lib/people';
import { paperUrl, slackUrl } from '@/lib/shared';

const levels = [
  { lx: 11, particles: '2,048³', mass: '15 million' },
  { lx: 12, particles: '4,096³', mass: '1.9 million' },
  { lx: 13, particles: '8,192³', mass: '240,000' },
  { lx: 14, particles: '16,384³', mass: '30,000' },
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

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <h1>The Caterpillar Project</h1>
        <div>
          <p className="lead">
            A suite of high-resolution simulations of 35 Milky Way-sized dark matter halos, made to
            understand how galaxies like ours were assembled.
          </p>
          <div className="actions">
            <Link href="/docs" className="button">
              Documentation
            </Link>
            <a href={paperUrl}>Griffen et al. (2016)</a>
          </div>
        </div>
      </section>

      <figure className="wide">
        <Universe />
        <figcaption>
          <b>Figure 1.</b> Structure forming under gravity. This is a small two-dimensional
          simulation running live in your browser. The Caterpillar runs are three-dimensional and
          far larger.
        </figcaption>
      </figure>

      <section>
        <header>
          <h2>The halos</h2>
          <p>
            Each halo was found in a parent volume 100 Mpc/<i>h</i> across, then simulated again at
            much higher resolution. They are similar in mass to the Milky Way&apos;s, but no two
            have the same history.
          </p>
        </header>
        <figure>
          <HaloAtlas />
          <figcaption>
            <b>Figure 2.</b> The first 24 Caterpillar halos at <i>z</i> = 0, with their positions in
            the parent volume. Circles show the virial radius. Values are for the highest-resolution
            runs in <a href={paperUrl}>Griffen et al. (2016)</a>. Age orders halos by when they
            reached half their present mass, oldest first.
          </figcaption>
        </figure>
      </section>

      <section id="method">
        <header>
          <h2>How the simulations were made</h2>
          <p>
            Simulating a whole volume at high resolution would cost far too much. The team ran it
            once at low resolution, then again for each chosen halo, adding detail only where that
            halo formed. Follow the steps with a small working version.{' '}
            <Link href="/method">Explore the real parent volume in 3D</Link>
          </p>
        </header>
        <figure>
          <Walkthrough />
          <figcaption>
            <b>Figure 3.</b> The zoom-in method in miniature, computed live in your browser. It has
            two dimensions, far fewer particles and simpler physics, and starts at redshift 24.
            Figures quoted in the text are from <a href={paperUrl}>Griffen et al. (2016)</a>.
          </figcaption>
        </figure>
      </section>

      <section>
        <header>
          <h2>Resolution</h2>
          <p>
            Every halo was run at several resolutions, each with eight times more particles than the
            last. The main halo stays the same while its smaller companions, the likely homes of
            dwarf galaxies, come into view.{' '}
            <Link href="/docs/technical/zooming-in">More on the zoom-in runs</Link>
          </p>
        </header>
        <figure>
          <ol className="levels">
            {levels.map(({ lx, particles, mass }) => (
              <li key={lx}>
                <Image
                  src={`/img/docs/Cat1_LX${lx}.jpg`}
                  alt={`Dark matter around halo Cat-1 at ${particles} effective particles`}
                  width={387}
                  height={400}
                  unoptimized
                />
                <b>{particles}</b>
                <span>
                  {mass} M<sub>☉</sub> per particle
                </span>
              </li>
            ))}
          </ol>
          <figcaption>
            <b>Figure 4.</b> Halo Cat-1 at four effective resolutions, LX11 to LX14.
          </figcaption>
        </figure>
      </section>

      <section>
        <header>
          <h2>Evolution</h2>
          <p>
            Each run has 320 snapshots, which makes it possible to follow a halo and its satellites
            through time in fine detail.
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
            <b>Figure 5.</b> A Milky Way-sized halo assembling, from the Caterpillar simulations.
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
            <b>Figure 6.</b> Papers citing Caterpillar each year, from OpenAlex. Updated weekly.
          </figcaption>
        </figure>
      </section>

      <section id="people">
        <header>
          <h2>People</h2>
          <p>Affiliations are as listed in 2019.</p>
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
            <Link href="/docs/usage/help-and-support">email the project lead</Link>.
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
