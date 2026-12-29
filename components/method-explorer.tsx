'use client';

import Image from 'next/image';
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import method from '@/content/method.json';
import { halos as published } from '@/lib/halos';
import { loadHalos, loadRuns, loadTrace, loadVolume } from '@/lib/method-data';
import { type ShapeKey, type Vec, enclose, geometry, shapes } from '@/lib/regions';
import { type CloudData, type Frame, type Look, MethodScene } from './method-scene';

const HUBBLE = 0.6711;
const steps = [
  { key: 'start', title: 'Initial conditions', seconds: 9 },
  { key: 'run', title: 'Parent simulation', seconds: 10 },
  { key: 'find', title: 'Find halos', seconds: 7 },
  { key: 'trace', title: 'Lagrangian volume', seconds: 9 },
  { key: 'refine', title: 'Refine', seconds: 9 },
  { key: 'rerun', title: 'Run again', seconds: 12 },
  { key: 'clean', title: 'Contamination', seconds: 9 },
] as const;
type Step = (typeof steps)[number]['key'];

const parameters: [ReactNode, string, string][] = [
  [<>Ω<sub>m</sub></>, '0.3175', 'Matter'],
  [<>Ω<sub>Λ</sub></>, '0.6825', 'Dark energy'],
  [<>Ω<sub>b</sub></>, '0.049', 'Ordinary matter'],
  [<i key="h">h</i>, '0.6711', 'Expansion rate'],
  [<>σ<sub>8</sub></>, '0.8344', 'Clumpiness'],
  [<><i>n</i><sub>s</sub></>, '0.9624', 'Tilt of the ripples'],
];

const levels = ['Parent', '8×', '64×', '512×'];
const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** Progress through part of a step, eased at both ends. */
const during = (s: number, from: number, to: number) => {
  const v = clamp((s - from) / (to - from));
  return v * v * (3 - 2 * v);
};
const factorAt = (list: number[], t: number) => {
  const v = clamp(t) * (list.length - 1);
  const i = Math.min(list.length - 2, Math.floor(v));
  return list[i] + (v - i) * (list[i + 1] - list[i]);
};
const redshift = (a: number) => {
  const z = 1 / a - 1;
  return z < 0.05 ? '0' : z < 10 ? z.toFixed(1) : z.toFixed(0);
};

function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="facts">
      {items.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function MethodExplorer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef<(HTMLButtonElement | null)[]>([]);
  const scene = useRef<MethodScene | null>(null);
  const [step, setStep] = useState<Step>('start');
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [followed, setFollowed] = useState(0);
  const [shapeKey, setShapeKey] = useState<ShapeKey>(geometry(method.follow[0].region).shape);
  const [level, setLevel] = useState(3);
  const [ready, setReady] = useState(false);
  const [trace, setTrace] = useState<{ id: number; data: CloudData } | null>(null);
  const [runs, setRuns] = useState<{ id: number; path: number[][] } | null>(null);
  const [problem, setProblem] = useState('');

  const halo = method.follow[followed];
  const paper = published[halo.id - 1];
  const radius = (paper.radius / 1000) * HUBBLE;
  const index = steps.findIndex(({ key }) => key === step);
  const used = geometry(halo.region);
  const home = useMemo(() => halo.position.map((v) => v - 50) as Vec, [halo]);
  const needsHalo = index >= 3;
  const waiting = !ready || (needsHalo && trace?.id !== halo.id) || (index >= 4 && runs?.id !== halo.id);

  useEffect(() => {
    if (!canvas.current) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let view: MethodScene;
    try {
      view = new MethodScene(canvas.current, still);
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only known once the canvas exists
      setProblem('This view needs WebGL, which is not available in this browser.');
      return;
    }
    scene.current = view;
    let open = true;
    Promise.all([loadVolume(), loadHalos()])
      .then(([volume, positions]) => {
        if (!open) return;
        view.set('volume', volume, 0.8);
        const chosen = new Float32Array(positions.length / 3);
        for (const at of method.chosen) chosen[at] = 1;
        view.mark(positions, chosen);
        setReady(true);
        if (still) setProgress(1);
        else setPlaying(true);
      })
      .catch(() => open && setProblem('The particle data could not be loaded. Please reload.'));
    return () => {
      open = false;
      view.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    if (!scene.current) return;
    scene.current.tags = method.follow.flatMap(({ position }, i) => {
      const element = tags.current[i];
      return element ? [{ element, position: position.map((v) => v - 50) as Vec }] : [];
    });
  }, [ready]);

  // the halo's own particles are only fetched once the story reaches it
  const wanted = index >= 2;
  useEffect(() => {
    if (!ready || !wanted) return;
    let open = true;
    const fail = () => open && setProblem('The particle data could not be loaded. Please reload.');
    loadTrace(halo)
      .then((data) => {
        if (!open || !scene.current) return;
        scene.current.set('trace', data, 0.2);
        scene.current.place('trace', home);
        setTrace({ id: halo.id, data });
        return loadRuns(halo).then((found) => {
          if (!open || !scene.current) return;
          const sizes = [0.2, 0.1, 0.055, 0.032];
          found.levels.forEach((cloud, i) => scene.current?.set(`run${i}`, cloud, sizes[i]));
          scene.current.set('heavy', found.heavy, 0.13);
          for (const name of ['run0', 'run1', 'run2', 'run3', 'heavy'])
            scene.current.place(name, home);
          setRuns({ id: halo.id, path: found.path });
        });
      })
      .catch(fail);
    return () => {
      open = false;
    };
  }, [halo, home, ready, wanted]);

  /** Which particles end up near the halo, and the shapes that enclose where they began. */
  const fits = useMemo(() => {
    if (trace?.id !== halo.id) return null;
    const { frames } = trace.data;
    const first = frames[0];
    const last = frames[frames.length - 1];
    const { reach, grow } = geometry(halo.region);
    const inside: boolean[] = [];
    const starts: Vec[] = [];
    for (let i = 0; i < first.length; i += 3) {
      const near = Math.hypot(last[i], last[i + 1], last[i + 2]) < reach * radius;
      inside.push(near);
      if (near) starts.push([first[i], first[i + 1], first[i + 2]]);
    }
    return {
      inside,
      count: starts.length,
      shapes: shapes.map((item) => ({ ...item, region: enclose(starts, item.key, grow) })),
    };
  }, [halo, radius, trace]);
  const fit = fits?.shapes.find(({ key }) => key === shapeKey) ?? null;
  const real = fits?.shapes.find(({ key }) => key === used.shape) ?? null;

  useEffect(() => {
    if (fits) scene.current?.recolour('trace', Float32Array.from(fits.inside, (v) => (v ? 2 : 0)));
  }, [fits, runs]);

  const spread = progress * 3;
  const splitting = Math.min(3, Math.ceil(spread - 0.001));
  const shownLevel = step === 'refine' ? splitting : level;

  useEffect(() => {
    const s = progress;
    const at = (offset: Vec, k = 1) => home.map((v, i) => v + offset[i] * k) as Vec;
    const centre = real?.region.centre ?? [0, 0, 0];
    const size = real ? Math.max(...real.region.axes.map((axis) => Math.hypot(...axis))) : 7;
    // the runs are centred on their own halo, which lands slightly to one side
    const shifted = centre.map((v, i) => v - halo.shift[i]) as Vec;
    const frame: Frame = {
      target: [0, 0, 0],
      distance: 245,
      looks: [],
      walls: 0,
      box: 0.75,
      rings: null,
      region: null,
      clear: null,
      tags: false,
    };
    if (step === 'start') {
      // ripples are drawn larger than life so they can be seen at all
      const ripple = during(s, 0.6, 1);
      // the walls dim again once the particles have picked up their pattern
      frame.walls = 0.85 * during(s, 0.38, 0.62) - 0.6 * during(s, 0.66, 0.9);
      frame.looks = [
        {
          cloud: 'volume',
          strength: 0.16 + 0.3 * during(s, 0.5, 0.8),
          time: 0,
          amp: 14 * ripple,
        },
      ];
    } else if (step === 'run') {
      frame.walls = 0.25 * (1 - during(s, 0, 0.12));
      frame.looks = [
        { cloud: 'volume', strength: 0.46 - 0.2 * s, time: s, amp: 1 + 13 * (1 - during(s, 0, 0.14)) },
      ];
    } else if (step === 'find') {
      const narrow = during(s, 0.62, 0.8);
      frame.looks = [{ cloud: 'volume', strength: 0.2 - 0.09 * narrow, time: 1 }];
      frame.rings = { appear: clamp(s / 0.55), narrow };
      frame.tags = s > 0.8;
    } else if (step === 'trace') {
      const back = 1 - during(s, 0.18, 0.72);
      frame.target = at(centre, 1 - back);
      frame.distance = (3.6 * size) / 0.9;
      frame.box = 0;
      frame.looks = [
        { cloud: 'volume', strength: 0.05, time: back },
        { cloud: 'trace', strength: 0.55 + 0.9 * (1 - back), time: back, groups: [0.3, 1, 0.9] },
      ];
      frame.region = fit && {
        shape: fit.region,
        origin: home,
        shown: during(s, 0.74, 0.95),
      };
    } else if (step === 'refine') {
      const part = splitting ? spread - (splitting - 1) : 0;
      const amp = splitting ? during(part, 0.25, 0.9) : 1;
      frame.target = at(shifted);
      frame.distance = (3.1 * size) / 0.9;
      frame.box = 0;
      const strengths = [0.8, 0.8, 0.8, 1];
      const before = splitting ? strengths[splitting - 1] : strengths[0];
      frame.looks = [
        {
          cloud: `run${splitting}`,
          strength: splitting ? before / 4 + (strengths[splitting] - before / 4) * amp : before,
          time: 0,
          amp,
        },
        { cloud: 'heavy', strength: 0.22, time: 0 },
      ];
      frame.region = real && {
        shape: { ...real.region, centre: shifted },
        origin: home,
        shown: 0.6,
      };
    } else {
      // follow the matter in from its starting patch, then close in on the finished halo
      const close = during(s, 0.35, 0.95);
      const clean = step === 'clean';
      if (runs?.id === halo.id) {
        const { path } = runs;
        frame.target = at([0, 1, 2].map((i) => factorAt(path.map((p) => p[i]), s)) as Vec);
      }
      frame.distance = (3.1 * size) ** (1 - close) * (clean ? 5.5 : 2) ** close;
      frame.box = 0;
      const strengths = [0.5, 0.22, 0.12, 0.1];
      const looks: Look[] = [
        { cloud: `run${level}`, strength: strengths[level] * (3 - 2 * during(s, 0, 0.6)), time: s },
        { cloud: 'heavy', strength: clean ? 0.5 : 0.16 * (1 - close), time: s, groups: [1, 1, 1] },
      ];
      frame.looks = looks;
      if (clean)
        frame.clear = {
          radius: halo.clear * HUBBLE,
          origin: home,
          shown: during(s, 0.9, 1),
        };
    }
    scene.current?.show(frame);
  }, [fit, halo, home, level, progress, ready, real, runs, splitting, spread, step]);

  useEffect(() => {
    if (!playing || waiting) return;
    const from = performance.now();
    const request = requestAnimationFrame(function move(now) {
      const next = progress + Math.min(0.05, (now - from) / 1000 / steps[index].seconds);
      setProgress(Math.min(1, next));
      if (next >= 1) setPlaying(false);
    });
    return () => cancelAnimationFrame(request);
  }, [index, playing, progress, waiting]);

  const go = useCallback((next: Step) => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setStep(next);
    setProgress(still ? 1 : 0);
    setPlaying(!still);
    if (scene.current) scene.current.zoom = 1;
  }, []);

  const follow = (i: number) => {
    if (i === followed) return;
    setFollowed(i);
    setShapeKey(geometry(method.follow[i].region).shape);
    if (needsHalo) {
      setProgress(0);
      setPlaying(true);
    }
  };

  const zoom = (factor: number) => {
    if (scene.current)
      scene.current.zoom = Math.max(0.4, Math.min(12, scene.current.zoom * factor));
  };
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  const parentTime = step === 'run' ? progress : step === 'trace' ? 1 - during(progress, 0.18, 0.72) : 0;
  const a =
    step === 'start'
      ? 1 / 128
      : step === 'refine'
        ? 1 / 64
        : step === 'find'
          ? 1
          : step === 'rerun' || step === 'clean'
            ? factorAt(halo.scaleFactors, progress)
            : factorAt(method.scaleFactors, parentTime);

  const picker = (
    <Choice
      label="Halo to follow"
      options={method.follow.map(({ id }, i) => ({ value: i, label: `Cat-${id}` }))}
      value={followed}
      onChange={follow}
    />
  );
  const detail = (
    <Choice
      label="Detail"
      options={levels.map((label, value) => ({ value, label }))}
      value={level}
      onChange={setLevel}
    />
  );
  const mass = 7.8e9 / 8 ** shownLevel;

  const panels: Record<Step, ReactNode> = {
    start: (
      <>
        <p>
          Six measured numbers describe the universe. They set how strong the first ripples in
          matter were at every size. The particles start on a plain grid, and the ripples nudge each
          one out of place.
        </p>
        <dl className="facts">
          {parameters.map(([symbol, value, name]) => (
            <div key={name}>
              <dt>
                {symbol} {name}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p>The nudges are drawn 14 times larger than they are.</p>
      </>
    ),
    run: (
      <>
        <p>
          Then gravity takes over. Slightly crowded places pull in more matter, and over 13.8 billion
          years the ripples become a web of filaments and halos.
        </p>
        <Facts
          items={[
            ['Width of the box', '149 Mpc'],
            [
              'Particles',
              <>
                1,024<sup>3</sup>
              </>,
            ],
            [
              'Mass of each',
              <>
                1.22 × 10<sup>8</sup> M<sub>☉</sub>
              </>,
            ],
            ['Starts at', 'Redshift 127'],
          ]}
        />
      </>
    ),
    find: (
      <>
        <p>
          A halo finder picks out every clump. Each ring is a halo from the project&apos;s own list of
          Milky Way-sized candidates, heaviest first. The pink rings are the first 24 chosen to be
          simulated again.
        </p>
        <p>Pick one to follow from here.</p>
        {picker}
        <Facts
          items={[
            [
              `Mass of Cat-${halo.id}`,
              <>
                {paper.mass.toFixed(2)} × 10<sup>12</sup> M<sub>☉</sub>
              </>,
            ],
            ['Radius', `${Math.round(paper.radius)} kpc`],
            [
              'Half its mass by',
              <>
                <i>z</i> = {paper.halfMass.toFixed(2)}
              </>,
            ],
          ]}
        />
      </>
    ),
    trace: (
      <>
        <p>
          Every particle near Cat-{halo.id} today is followed back to the start. The patch they came
          from is the Lagrangian volume. It is wrapped in a simple shape, so the same patch can be
          filled with finer particles.
        </p>
        {picker}
        <div className="shape-head">
          <span>Shape</span>
          <span>
            Volume (Mpc<sup>3</sup>)
          </span>
        </div>
        <ul className="shapes">
          {fits?.shapes.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                aria-pressed={item.key === shapeKey}
                onClick={() => {
                  setShapeKey(item.key);
                  setPlaying(false);
                  setProgress(1);
                }}
              >
                <span>
                  {item.label}
                  {item.key === used.shape && <small>Used by the project</small>}
                </span>
                <span>{Math.round(item.region.volume / HUBBLE ** 3).toLocaleString('en')}</span>
              </button>
            </li>
          ))}
        </ul>
      </>
    ),
    refine: (
      <>
        <p>
          Inside the shape, each particle is split into eight lighter ones, again and again, and
          finer ripples are added. Outside, particles stay heavy: they only need to pull on the halo
          from a distance.
        </p>
        <Choice
          label="Detail"
          options={levels.map((label, value) => ({ value, label }))}
          value={splitting}
          onChange={(value) => {
            setPlaying(false);
            setProgress(value / 3);
          }}
        />
        <Facts
          items={[
            ['Particles in the region', halo.fine[shownLevel].toLocaleString('en')],
            [
              'Mass of each',
              <>
                {mass >= 1e9 ? `${(mass / 1e9).toFixed(1)} billion` : `${Math.round(mass / 1e6)} million`}{' '}
                M<sub>☉</sub>
              </>,
            ],
          ]}
        />
        <p>
          The project went much further. At LX14, each parent particle became 4,096, weighing 30,000
          Suns apiece.
        </p>
      </>
    ),
    rerun: (
      <>
        <p>
          The same patch runs forward again. The same halo forms, but with more particles, smaller
          clumps appear inside it: the homes of dwarf galaxies.
        </p>
        {detail}
        <Facts
          items={[
            ['Particles in the region', halo.fine[level].toLocaleString('en')],
            ['Halo radius', `${Math.round(paper.radius)} kpc`],
          ]}
        />
        {halo.id === 1 && (
          <figure>
            <Image
              src="/img/docs/Cat1_LX14.jpg"
              alt="Dark matter in Cat-1 at the project's LX14 resolution, with many small clumps"
              width={387}
              height={400}
              unoptimized
            />
            <figcaption>Cat-1 in the project&apos;s own LX14 run.</figcaption>
          </figure>
        )}
      </>
    ),
    clean: (
      <>
        <p>
          Heavy particles from outside (blue) can drift in as the halo grows. If they reach it, they
          disturb it. The green sphere shows how much space stayed clear in this run:{' '}
          {halo.clear.toFixed(1)} Mpc.
        </p>
        {picker}
        <h3>Clear space in the project&apos;s runs of Cat-{halo.id}</h3>
        <ol className="clear">
          {halo.contamination.map((value, i) => (
            <li key={i}>
              <span>LX{i + 11}</span>
              <i style={{ width: `${(value / 2.6) * 100}%` }} />
              <span>{value.toFixed(2)} Mpc</span>
            </li>
          ))}
        </ol>
        <p>
          The halo reaches {(paper.radius / 1000).toFixed(2)} Mpc. The team aimed for about 1 Mpc of
          clear space.
        </p>
      </>
    ),
  };

  return (
    <section className="explorer" aria-label="Interactive view of the method">
      <div className="explorer-view">
        <canvas
          ref={canvas}
          tabIndex={0}
          role="img"
          aria-label={`${steps[index].title}. Use the arrow keys to turn the view.`}
          onKeyDown={(event) => {
            const by = {
              ArrowLeft: [-0.1, 0],
              ArrowRight: [0.1, 0],
              ArrowUp: [0, 0.1],
              ArrowDown: [0, -0.1],
            }[event.key];
            if (!by) return;
            event.preventDefault();
            scene.current?.turn(by[0], by[1]);
          }}
          onPointerDown={(event) =>
            fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
          }
          onPointerMove={(event) => {
            const all = fingers.current;
            if (!all.has(event.pointerId)) return;
            const gap = () => {
              const [p, q] = [...all.values()];
              return Math.hypot(p.x - q.x, p.y - q.y);
            };
            const before = all.size === 2 ? gap() : 0;
            all.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (before) zoom(gap() / before);
          }}
          onPointerUp={(event) => fingers.current.delete(event.pointerId)}
          onPointerCancel={(event) => fingers.current.delete(event.pointerId)}
        />
        {step === 'start' && ready && (
          <ul className="chips" aria-hidden="true">
            {parameters.map(([symbol, value], i) => {
              const fly = during(progress, 0.08 + i * 0.045, 0.28 + i * 0.045);
              return (
                <li key={value} style={{ '--fly': fly, '--row': i } as CSSProperties}>
                  {symbol} <b>{value}</b>
                </li>
              );
            })}
          </ul>
        )}
        {method.follow.map(({ id }, i) => (
          <button
            key={id}
            ref={(element) => {
              tags.current[i] = element;
            }}
            hidden
            type="button"
            className="halo-tag"
            aria-pressed={i === followed}
            onClick={() => follow(i)}
          >
            Cat-{id}
          </button>
        ))}
        <div className="explorer-zoom">
          <button type="button" aria-label="Zoom in" onClick={() => zoom(1.35)}>
            +
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.35)}>
            −
          </button>
        </div>
        {(problem || waiting) && (
          <p className="explorer-note" role="status">
            {problem || 'Loading particles'}
          </p>
        )}
      </div>

      <div className="explorer-panel" key={step}>
        <h2>{steps[index].title}</h2>
        {panels[step]}
        {index < steps.length - 1 && (
          <button type="button" className="next-step" onClick={() => go(steps[index + 1].key)}>
            Next: {steps[index + 1].title}
          </button>
        )}
      </div>

      <div className="explorer-bar">
        <div className="explorer-time">
          <button
            type="button"
            disabled={waiting}
            onClick={() => {
              if (playing) return setPlaying(false);
              if (progress === 1) setProgress(0);
              setPlaying(true);
            }}
          >
            {playing ? 'Pause' : progress === 1 ? 'Replay' : 'Play'}
          </button>
          <label htmlFor="method-progress">
            Redshift <output>{redshift(a)}</output>
          </label>
          <input
            id="method-progress"
            type="range"
            min={0}
            max={1}
            step={0.002}
            value={progress}
            aria-label={`Progress through ${steps[index].title}`}
            aria-valuetext={`${Math.round(progress * 100)}%, redshift ${redshift(a)}`}
            onChange={(event) => {
              setPlaying(false);
              setProgress(Number(event.target.value));
            }}
          />
        </div>
        <ol>
          {steps.map(({ key, title }, i) => (
            <li key={key}>
              <button
                type="button"
                aria-current={key === step ? 'step' : undefined}
                onClick={() => go(key)}
              >
                <span>{i + 1}</span>
                {title}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
