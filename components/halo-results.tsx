'use client';

import { track } from '@/lib/analytics';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import table from '@/content/halo-table.json';
import { type Curve, Plot, type Point, type Series } from './plot';
import type { ResultMaths } from './results-maths';
import { Typeset } from './typeset';

type Halo = (typeof table)[number];
type CurveName = 'nvmax' | 'ninfall' | 'shmf' | 'fsubr' | 'nr' | 'prof' | 'resid' | 'mah';
interface Data {
  halos: ({ id: number; conv: number } & Record<CurveName, Curve>)[];
  aquarius: Record<'nvmax' | 'shmf' | 'fsubr' | 'nr', Curve>;
  meanMah: Point[];
  cm: { band: [number, number, number][]; fit: [Point, Point] };
  convergence: { lx: number; pts: Point[] }[];
}

export type Figure =
  | 'cm'
  | 'mah'
  | 'profile'
  | 'vmax'
  | 'shmf'
  | 'fraction'
  | 'number'
  | 'convergence';

/** The panels each figure offers. */
const views: Record<Figure, string[]> = {
  cm: [],
  mah: ['Mass', 'Normalized', 'Relative to mean'],
  profile: ['Profile', 'Einasto residuals'],
  vmax: ['At z = 0', 'At infall'],
  shmf: ['Differential', 'Mass-weighted'],
  fraction: [],
  number: [],
  convergence: [],
};
const files: Record<Figure, string[]> = {
  cm: ['concentration-mass'],
  mah: ['mass-accretion', 'mass-accretion', 'mass-accretion'],
  profile: ['density-profile', 'density-residual'],
  vmax: ['vmax-function', 'vmax-function-infall'],
  shmf: ['subhalo-mass-function', 'subhalo-mass-function'],
  fraction: ['subhalo-mass-fraction'],
  number: ['subhalo-number-density'],
  convergence: ['vmax-convergence'],
};

const AQUARIUS = '#e0b768';
/** Dark to light blue, the hue of the density images. */
const ramp = ['#2f6ea6', '#cfe8ff'];
const mix = (t: number) =>
  `#${[1, 3, 5]
    .map((i) => {
      const [a, b] = ramp.map((hex) => parseInt(hex.slice(i, i + 2), 16));
      return Math.round(a + (b - a) * t)
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;

// Cat-7 is in the middle of a major merger, so it does not set the ends of the scale
const colourings = [
  { key: 'c', label: 'Concentration', digits: 1 },
  { key: 'zform', label: 'Formation redshift', digits: 2 },
  { key: 'mvir', label: 'Virial mass', digits: 2 },
] as const;
const ends = (key: (typeof colourings)[number]['key']) => {
  const values = table.filter(({ id }) => id !== 7).map((halo) => halo[key]);
  return [Math.min(...values), Math.max(...values)];
};

const epochs = [9, 4, 2, 1, 0.5, 0.2, 0].map((z) => ({ at: 1 / (1 + z), text: z === 9 ? 'z = 9' : String(z) }));

export function HaloResults({
  show,
  from = 1,
  text,
  maths,
  heading: Heading = 'h3',
}: {
  show: Figure[];
  /** Number of the first figure. */
  from?: number;
  /** Title and caption of each figure, typeset on the server. */
  text: Partial<Record<Figure, { title: string; caption: ReactNode }>>;
  maths: ResultMaths;
  /** Level of the figure titles. */
  heading?: 'h2' | 'h3';
}) {
  const place = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Data | null>(null);
  const [problem, setProblem] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [colouring, setColouring] = useState<(typeof colourings)[number]>(colourings[0]);
  const [relaxed, setRelaxed] = useState(false);
  const [chosen, setChosen] = useState<Partial<Record<Figure, number>>>({});

  useEffect(() => {
    let open = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        fetch('/data/results.json')
          .then((response) => {
            if (!response.ok) throw new Error(String(response.status));
            return response.json();
          })
          .then((found: Data) => open && setData(found))
          .catch(() => open && setProblem(true));
      },
      { rootMargin: '400px' },
    );
    if (place.current) observer.observe(place.current);
    return () => {
      open = false;
      observer.disconnect();
    };
  }, []);

  const pick = useCallback((halo: number) => setPicked((now) => (now === halo ? null : halo)), []);
  const active = hovered ?? picked;
  const halo = table.find(({ id }) => id === active);
  const [low, high] = ends(colouring.key);

  const plots = useMemo(() => {
    if (!data) return null;
    const lists = table.filter((item) => item.relaxed || !relaxed);
    const colour = (item: Halo) =>
      mix(Math.max(0, Math.min(1, (item[colouring.key] - low) / (high - low))));
    const each = (
      curve: (own: Data['halos'][number], item: Halo) => Curve,
      more: (own: Data['halos'][number], item: Halo) => Partial<Series> = () => ({}),
    ): Series[] =>
      lists.map((item) => {
        const own = data.halos[item.id - 1];
        return {
          key: `cat-${item.id}`,
          halo: item.id,
          name: `Cat-${item.id}`,
          colour: colour(item),
          curve: curve(own, item),
          ...more(own, item),
        };
      });
    const aquarius = (name: keyof Data['aquarius'], change = (p: Point): Point => p): Series => ({
      key: 'aquarius',
      name: 'Aq-A-2',
      colour: AQUARIUS,
      curve: data.aquarius[name].map((p) => p && change(p)),
    });
    const mean = (a: number) => {
      const list = data.meanMah;
      const i = Math.max(1, list.findIndex(([at]) => at >= a));
      const [p, q] = [list[i - 1], list[i]];
      // the first points can share an x
      return p[1] + ((a - p[0]) / (q[0] - p[0] || 1)) * (q[1] - p[1]);
    };
    const weighted = ([m, n]: Point): Point => [m, n + 2 * m];
    const last = (curve: Curve) => (curve[curve.length - 1] as Point)[1];
    const unrelaxed = (_: unknown, item: Halo) => ({ dashed: !item.relaxed });
    return {
      cm: [each((_, item) => [[Math.log10(item.mvir) + 12, Math.log10(item.c)]], unrelaxed)],
      mah: [
        [
          ...each((own) => own.mah),
          { key: 'mean', name: 'Mean', colour: '#fff', dashed: true, curve: data.meanMah },
        ],
        each((own) => own.mah.map((p) => p && [p[0], 10 ** (p[1] - last(own.mah))])),
        each((own) =>
          own.mah
            .filter((p) => p && p[0] >= data.meanMah[0][0])
            .map((p) => p && [p[0], 10 ** (p[1] - mean(p[0]))]),
        ),
      ],
      profile: [
        each((own) => own.prof, (own, item) => ({ dashed: !item.relaxed, from: own.conv })),
        each((own) => own.resid, unrelaxed),
      ],
      vmax: [[...each((own) => own.nvmax), aquarius('nvmax')], each((own) => own.ninfall)],
      shmf: [
        [...each((own) => own.shmf), aquarius('shmf')],
        [...each((own) => own.shmf.map((p) => p && weighted(p))), aquarius('shmf', weighted)],
      ],
      fraction: [[...each((own) => own.fsubr), aquarius('fsubr')]],
      number: [[...each((own) => own.nr), aquarius('nr')]],
      convergence: [
        data.convergence.map(({ lx, pts }, i) => ({
          key: `lx${lx}`,
          name: `LX${lx}`,
          colour: mix(i / 3),
          curve: pts,
        })),
      ],
    } satisfies Record<Figure, Series[][]>;
  }, [colouring, data, high, low, relaxed]);

  const draw = (figure: Figure, view: number) => {
    if (!plots || !data) return null;
    const common = {
      label: `${text[figure]?.title}${views[figure][view] ? `: ${views[figure][view]}` : ''}`,
      series: plots[figure][view],
      active,
      onHover: setHovered,
      onPick: pick,
    };
    const level = (value: number, name?: string) =>
      function Level(at: (p: Point) => Point) {
        const [x1, y] = at([-9, value]);
        const [x2] = at([99, value]);
        return <line key={name} className="plot-level" x1={x1} x2={x2} y1={y} y2={y} />;
      };
    if (figure === 'cm') {
      const { band, fit } = data.cm;
      return (
        <Plot
          {...common}
          dots
          x={axes.cm.x(maths)}
          y={axes.cm.y(maths)}
          back={(at) => (
            <>
              <path
                className="plot-band"
                d={`M${[...band.map(([m, lo]) => at([m, lo])), ...band.toReversed().map(([m, , hi]) => at([m, hi]))].join('L')}Z`}
              />
              <path className="plot-fit" d={`M${fit.map(at).join('L')}`} />
            </>
          )}
        />
      );
    }
    const pair = axes[figure];
    const axis = Array.isArray(pair) ? pair[view] : pair;
    const back =
      figure === 'mah' && view === 2
        ? level(1)
        : figure === 'profile' && view === 1
          ? level(0)
          : undefined;
    return (
      <Plot
        {...common}
        x={axis.x(maths)}
        y={axis.y(maths)}
        top={figure === 'mah' ? epochs : undefined}
        back={back}
      />
    );
  };

  return (
    <div className="results" ref={place}>
      <div className="results-bar">
        <div className="results-controls">
          <label>
            Halo
            <select
              value={picked ?? ''}
              onChange={(event) => setPicked(Number(event.target.value) || null)}
            >
              <option value="">All</option>
              {table.map(({ id }) => (
                <option key={id} value={id}>
                  Cat-{id}
                </option>
              ))}
            </select>
          </label>
          <label>
            Color by
            <select
              value={colouring.key}
              onChange={(event) =>
                setColouring(colourings.find(({ key }) => key === event.target.value)!)
              }
            >
              {colourings.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <span className="results-scale">
            <Typeset html={maths[colouring.key]} />
            <span>{low.toFixed(colouring.digits)}</span>
            <i style={{ background: `linear-gradient(to right, ${ramp.join(',')})` }} />
            <span>{high.toFixed(colouring.digits)}</span>
          </span>
          <label className="results-check">
            <input
              type="checkbox"
              checked={relaxed}
              onChange={(event) => setRelaxed(event.target.checked)}
            />
            Relaxed hosts only
          </label>
        </div>
        <dl aria-live="polite">
          {(
            [
              ['name', halo ? `Cat-${halo.id}` : null],
              ['mvir', halo?.mvir.toFixed(2)],
              ['rvir', halo?.rvir.toFixed(0)],
              ['c', halo?.c.toFixed(2)],
              ['vmax', halo?.vmax.toFixed(0)],
              ['zform', halo?.zform.toFixed(2)],
              ['zlmm', halo?.zlmm.toFixed(2)],
              ['fsub', halo?.fsub.toFixed(3)],
              ['alpha', halo?.alpha.toFixed(3)],
              ['state', halo && (halo.relaxed ? 'Relaxed' : 'Unrelaxed')],
            ] as const
          ).map(([key, value]) => (
            <div key={key}>
              <dt>
                {key === 'name' ? 'Halo' : key === 'state' ? 'State' : <Typeset html={maths[key]} />}
              </dt>
              <dd>{value ?? '–'}</dd>
            </div>
          ))}
        </dl>
      </div>
      {problem && <p role="status">The figure data could not be loaded. Please reload.</p>}
      <div className="results-grid">
        {show.map((figure, i) => {
          const view = chosen[figure] ?? 0;
          const about = text[figure];
          const aquarius = plots?.[figure][view].some(({ key }) => key === 'aquarius');
          return (
            <figure key={figure} id={`figure-${figure}`}>
              <div className="results-head">
                <Heading>{about?.title}</Heading>
                {views[figure].length > 0 && (
                  <div className="choice" role="group" aria-label={`Panel: ${about?.title}`}>
                    {views[figure].map((name, v) => (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={v === view}
                        onClick={() => setChosen((now) => ({ ...now, [figure]: v }))}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {draw(figure, view) ?? <div className="plot" />}
              <ul className="results-key">
                {figure === 'convergence' ? (
                  [11, 12, 13, 14].map((lx, n) => (
                    <li key={lx}>
                      <i style={{ borderColor: mix(n / 3) }} />
                      LX{lx}
                    </li>
                  ))
                ) : (
                  <li>
                    {figure === 'cm' ? (
                      <i className="dot" style={{ background: mix(0.6) }} />
                    ) : (
                      <i style={{ borderColor: mix(0.6) }} />
                    )}
                    {figure === 'cm' || figure === 'profile' ? 'Relaxed host' : 'Caterpillar hosts'}
                  </li>
                )}
                {figure === 'cm' && !relaxed && (
                  <li>
                    <i className="dot" style={{ boxShadow: `inset 0 0 0 2px ${mix(0.6)}` }} />
                    Unrelaxed host
                  </li>
                )}
                {figure === 'profile' && !relaxed && (
                  <li>
                    <i style={{ borderColor: mix(0.6), borderStyle: 'dashed' }} />
                    Unrelaxed host
                  </li>
                )}
                {figure === 'cm' && (
                  <li>
                    <i style={{ borderColor: '#a4b8cd' }} />
                    Parent volume, relaxed halos
                  </li>
                )}
                {figure === 'mah' && view === 0 && (
                  <li>
                    <i style={{ borderColor: '#fff', borderStyle: 'dashed' }} />
                    Mean
                  </li>
                )}
                {aquarius && (
                  <li>
                    <i style={{ borderColor: AQUARIUS }} />
                    Aq-A-2
                  </li>
                )}
                <li>
                  <a
                    href={`/files/results/${files[figure][view]}.csv`}
                    download
                    onClick={() => track('csv_downloaded', { file: files[figure][view] })}
                  >
                    Download CSV
                  </a>
                </li>
              </ul>
              <figcaption>
                <b>Figure {from + i}.</b> {about?.caption}
              </figcaption>
            </figure>
          );
        })}
      </div>
    </div>
  );
}

type Maths = ResultMaths;
const axes = {
  cm: {
    x: (m: Maths) => ({ domain: [11.7, 12.4] as Point, ticks: [11.8, 12, 12.2, 12.4], label: m.logMvir }),
    y: (m: Maths) => ({ domain: [0.2, 1.4] as Point, ticks: [0.2, 0.4, 0.6, 0.8, 1, 1.2, 1.4], label: m.logC }),
  },
  mah: [
    {
      x: (m: Maths) => ({ domain: [0, 1] as Point, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1], label: m.a }),
      y: (m: Maths) => ({ domain: [6, 13] as Point, log: true, label: m.mvirSun }),
    },
    {
      x: (m: Maths) => ({ domain: [0, 1] as Point, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1], label: m.a }),
      y: (m: Maths) => ({ domain: [0, 1.2] as Point, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1, 1.2], label: m.mNormal }),
    },
    {
      x: (m: Maths) => ({ domain: [0, 1] as Point, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1], label: m.a }),
      y: (m: Maths) => ({ domain: [0, 4.5] as Point, ticks: [0, 1, 2, 3, 4], label: m.mMean }),
    },
  ],
  profile: [
    {
      x: (m: Maths) => ({ domain: [-1.2, 3] as Point, log: true, label: m.r }),
      y: (m: Maths) => ({ domain: [6.6, 9.3] as Point, log: true, label: m.r2rho }),
    },
    {
      x: (m: Maths) => ({ domain: [-0.3, 2.6] as Point, log: true, label: m.r }),
      y: (m: Maths) => ({ domain: [-0.3, 0.3] as Point, ticks: [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3], label: m.dlnrho }),
    },
  ],
  vmax: [
    {
      x: (m: Maths) => ({ domain: [0, 2.3] as Point, log: true, label: m.vmaxAxis }),
      y: (m: Maths) => ({ domain: [0, 5] as Point, log: true, label: m.nvmax }),
    },
    {
      x: (m: Maths) => ({ domain: [0, 2.3] as Point, log: true, label: m.vinfall }),
      y: (m: Maths) => ({ domain: [0, 5] as Point, log: true, label: m.ninfall }),
    },
  ],
  shmf: [
    {
      x: (m: Maths) => ({ domain: [5.7, 10.5] as Point, log: true, label: m.msub }),
      y: (m: Maths) => ({ domain: [-10, -1] as Point, log: true, label: m.dndm }),
    },
    {
      x: (m: Maths) => ({ domain: [5.7, 10.5] as Point, log: true, label: m.msub }),
      y: (m: Maths) => ({ domain: [8.8, 11.2] as Point, log: true, label: m.m2dndm }),
    },
  ],
  fraction: {
    x: (m: Maths) => ({ domain: [-2, 0] as Point, log: true, label: m.rRvir }),
    y: (m: Maths) => ({ domain: [-5, 0] as Point, log: true, label: m.fsubr }),
  },
  number: {
    x: (m: Maths) => ({ domain: [-2, 0.3] as Point, log: true, label: m.rRvir }),
    y: (m: Maths) => ({ domain: [-3, 1.6] as Point, log: true, label: m.nr }),
  },
  convergence: {
    x: (m: Maths) => ({ domain: [-2, 0] as Point, log: true, label: m.vVvir }),
    y: (m: Maths) => ({ domain: [0, 4.3] as Point, log: true, label: m.nvmax }),
  },
};
