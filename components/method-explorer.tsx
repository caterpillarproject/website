'use client';

import Image from 'next/image';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import method from '@/content/method.json';
import { halos as published } from '@/lib/halos';
import { type ShapeKey, type Vec, depth, enclose, geometry, shapes } from '@/lib/regions';
import { type Cloud, type Drawing, Scene } from './method-scene';

const HUBBLE = 0.6711;
const CENTRE: Vec = [50, 50, 50];
const LAST = method.scaleFactors.length - 1;
const NOTHING: Vec = [0, 0, 0];

const levels = [
  { lx: 10, mass: '120 million', softening: 904, name: 'Parent' },
  { lx: 11, mass: '15 million', softening: 452 },
  { lx: 12, mass: '1.9 million', softening: 228 },
  { lx: 13, mass: '240,000', softening: 152 },
  { lx: 14, mass: '30,000', softening: 76 },
];

const stages = [
  { key: 'parent', title: 'Parent volume' },
  { key: 'choose', title: 'Halo selection' },
  { key: 'trace', title: 'Lagrangian volume' },
  { key: 'enclose', title: 'Region shape' },
  { key: 'levels', title: 'Resolution levels' },
  { key: 'contamination', title: 'Contamination' },
] as const;
type Stage = (typeof stages)[number]['key'];

interface HaloData {
  id: number;
  frames: Int16Array[];
}

const short = (value: number) =>
  value >= 1e9
    ? `${(value / 1e9).toFixed(1)} billion`
    : value >= 1e6
      ? `${(value / 1e6).toFixed(value < 1e7 ? 1 : 0)} million`
      : Math.round(value / 100) * 100 >= 1e4
        ? (Math.round(value / 1000) * 1000).toLocaleString('en')
        : (Math.round(value / 100) * 100).toLocaleString('en');

function split<T extends Uint16Array | Int16Array>(data: T, count: number) {
  return Array.from(
    { length: data.length / 3 / count },
    (_, i) => data.subarray(i * count * 3, (i + 1) * count * 3) as T,
  );
}

const read = (path: string) =>
  fetch(path).then((response) => {
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.arrayBuffer();
  });

/** A parent cell and its neighbours, with the middle one split 8 ways per level. */
function cellCloud(side: number): Cloud {
  const points: number[] = [];
  const kinds: number[] = [];
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++)
      for (let k = -2; k <= 2; k++) {
        if (!i && !j && !k) continue;
        points.push(i, j, k);
        kinds.push(0);
      }
  for (let i = 0; i < side; i++)
    for (let j = 0; j < side; j++)
      for (let k = 0; k < side; k++) {
        points.push(...[i, j, k].map((v) => (v + 0.5) / side - 0.5));
        kinds.push(2);
      }
  return {
    count: kinds.length,
    frames: [new Float32Array(points)],
    periodic: false,
    anchor: CENTRE,
    kinds: new Float32Array(kinds),
  };
}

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

export function MethodExplorer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  const [stage, setStage] = useState<Stage>('parent');
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [haloId, setHaloId] = useState(1);
  const [reach, setReach] = useState<4 | 5>(5);
  const [shapeKey, setShapeKey] = useState<ShapeKey>(geometry(method.halos[0].region).shape);
  const [level, setLevel] = useState(14);
  const [volume, setVolume] = useState(false);
  const [data, setData] = useState<HaloData | null>(null);
  const [problem, setProblem] = useState('');

  const halo = method.halos[haloId - 1];
  const paper = published[haloId - 1];
  const index = stages.findIndex(({ key }) => key === stage);
  const used = geometry(halo.region);
  const loaded = data?.id === haloId ? data : null;

  useEffect(() => {
    if (!canvas.current || !overlay.current) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let view: Scene;
    try {
      view = new Scene(canvas.current, overlay.current, still);
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only known once the canvas exists
      setProblem('This page needs WebGL, which is not available in this browser.');
      return;
    }
    scene.current = view;
    let open = true;
    read('/data/method/volume.bin')
      .then((buffer) => {
        if (!open) return;
        view.load('volume', {
          count: method.volumeCount,
          frames: split(new Uint16Array(buffer), method.volumeCount),
          periodic: true,
          anchor: CENTRE,
          kinds: new Float32Array(method.volumeCount),
        });
        setVolume(true);
        if (still) setTime(LAST);
        else setPlaying(true);
      })
      .catch(() => open && setProblem('The particle data could not be loaded. Please reload.'));
    const resize = new ResizeObserver(view.draw);
    resize.observe(canvas.current);
    return () => {
      open = false;
      resize.disconnect();
      view.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    let open = true;
    read(`/data/method/cat-${haloId}.bin`)
      .then((buffer) => {
        if (open)
          setData({
            id: haloId,
            frames: split(new Int16Array(buffer), method.halos[haloId - 1].count),
          });
      })
      .catch(() => open && setProblem('The particle data could not be loaded. Please reload.'));
    return () => {
      open = false;
    };
  }, [haloId]);

  /** Every shape fitted to this halo, with the nearest particle left outside each. */
  const fits = useMemo(() => {
    if (!loaded) return null;
    const [first] = loaded.frames;
    const now = loaded.frames[LAST];
    const point = (from: Int16Array, p: number): Vec => [
      from[3 * p] / 1000,
      from[3 * p + 1] / 1000,
      from[3 * p + 2] / 1000,
    ];
    const count = first.length / 3;
    const starts = Array.from({ length: count }, (_, p) => point(first, p));
    const away = Array.from({ length: count }, (_, p) => Math.hypot(...point(now, p)));
    const radius = (paper.radius / 1000) * HUBBLE;
    const members = ([4, 5] as const).map((n) => away.map((r) => r < n * radius));
    const { reach: held, grow } = geometry(halo.region);
    const inside = members[held - 4];
    return {
      members,
      shapes: shapes.map((item) => {
        const region = enclose(
          starts.filter((_, p) => inside[p]),
          item.key,
          grow,
        );
        const kept = starts.map((p) => depth(region, p) <= 1.000001);
        const nearest = Math.min(...away.filter((_, p) => !kept[p]));
        return { ...item, region, kept, nearest: nearest / HUBBLE };
      }),
    };
  }, [halo, loaded, paper]);
  const fit = fits?.shapes.find(({ key }) => key === shapeKey) ?? null;

  useEffect(() => {
    if (!loaded || !fits || !fit) return;
    const inside = fits.members[(stage === 'trace' ? reach : geometry(halo.region).reach) - 4];
    scene.current?.load('halo', {
      count: inside.length,
      frames: loaded.frames,
      periodic: false,
      anchor: halo.position as Vec,
      kinds: Float32Array.from(inside, (member, p) =>
        member ? 2 : stage !== 'trace' && fit.kept[p] ? 1 : 0,
      ),
    });
  }, [fit, fits, halo, loaded, reach, stage]);

  useEffect(() => {
    scene.current?.load('cell', cellCloud(2 ** (level - 10)));
  }, [level]);

  const size = fit ? Math.max(...fit.region.axes.map((axis) => Math.hypot(...axis))) : 8;
  useEffect(() => {
    const base: Drawing = {
      origin: halo.position as Vec,
      distance: 235,
      time,
      look: { volume: 0, halo: 0, cell: 0 },
      groups: [1, 1, 1],
      box: false,
      markers: [],
      region: null,
      sphere: null,
      cube: 0,
    };
    const scenes: Record<Stage, Partial<Drawing>> = {
      parent: { origin: CENTRE, look: { volume: 0.55, halo: 0, cell: 0 }, box: true },
      choose: {
        origin: CENTRE,
        time: LAST,
        look: { volume: 0.22, halo: 0, cell: 0 },
        box: true,
        markers: method.halos.map(({ id, position }) => ({
          position: position as Vec,
          label: `Cat-${id}`,
          strong: id === haloId,
        })),
      },
      trace: {
        // follow the patch as it moves
        origin: halo.position.map(
          (v, i) => v + (fit ? fit.region.centre[i] * (1 - time / LAST) : 0),
        ) as Vec,
        distance: 3.4 * size,
        look: { volume: 0.4, halo: 0.9, cell: 0 },
        groups: [0, 0, 1],
      },
      enclose: {
        time: 0,
        origin: fit
          ? (halo.position.map((v, i) => v + fit.region.centre[i]) as Vec)
          : (halo.position as Vec),
        distance: 3.4 * size,
        look: { volume: 0.15, halo: 0.9, cell: 0 },
        groups: [0.4, 0.6, 1],
        region: fit && {
          ...fit.region,
          centre: NOTHING,
        },
      },
      levels: { distance: 4.6, look: { volume: 0, halo: 0, cell: [0.9, 0.9, 0.8, 0.5, 0.22][level - 10] }, cube: 2 ** (level - 10) },
      contamination: {
        distance: time > LAST - 0.6 ? 6.5 : 4.2 * size,
        look: { volume: 0, halo: 0.8, cell: 0 },
        groups: [1.2, 0.35, 0.35],
        sphere:
          fit && time === LAST && Number.isFinite(fit.nearest)
            ? {
                radius: fit.nearest * HUBBLE,
                label: `${fit.nearest.toFixed(2)} Mpc clear`,
              }
            : null,
      },
    };
    scene.current?.show({ ...base, ...scenes[stage] });
  }, [fit, halo, haloId, level, size, stage, time]);

  const goal = stage === 'trace' ? 0 : LAST;
  useEffect(() => {
    if (!playing) return;
    const from = performance.now();
    const began = time;
    const request = requestAnimationFrame(function move(now) {
      const passed = Math.min(0.12, (now - from) / 700);
      const next = began + Math.sign(goal - began) * passed;
      if (Math.abs(goal - began) <= passed) {
        setTime(goal);
        setPlaying(false);
      } else setTime(next);
    });
    return () => cancelAnimationFrame(request);
  }, [playing, time, goal]);

  const go = useCallback(
    (next: Stage) => {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const start = next === 'trace' ? LAST : 0;
      const finish = LAST - start;
      const moves = next === 'parent' || next === 'trace' || next === 'contamination';
      setStage(next);
      setTime(moves && still ? finish : start);
      setPlaying(moves && !still);
      if (scene.current) scene.current.zoom = 1;
    },
    [],
  );

  const choose = (id: number) => {
    setHaloId(id);
    // open on the shape the project picked for this halo
    const { shape, reach: held } = geometry(method.halos[id - 1].region);
    setShapeKey(shape);
    setReach(held);
  };

  const zoom = (factor: number) => {
    if (!scene.current) return;
    scene.current.zoom = Math.max(0.4, Math.min(8, scene.current.zoom * factor));
    scene.current.draw();
  };
  const turn = (x: number, y: number) => {
    if (!scene.current) return;
    scene.current.yaw += x;
    scene.current.pitch = Math.max(-1.5, Math.min(1.5, scene.current.pitch + y));
    scene.current.draw();
  };
  const hands = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);

  const a =
    method.scaleFactors[Math.floor(time)] +
    (time % 1) *
      ((method.scaleFactors[Math.floor(time) + 1] ?? 1) - method.scaleFactors[Math.floor(time)]);
  const redshift = (1 / a - 1).toFixed(1);
  const timed = stage === 'parent' || stage === 'trace' || stage === 'contamination';

  const patch = useMemo(() => {
    if (!loaded || !fits) return null;
    const inside = fits.members[reach - 4];
    const first = loaded.frames[0];
    let reached = 0;
    const middle = [0, 0, 0];
    const total = inside.filter(Boolean).length;
    inside.forEach((member, p) => {
      if (member) for (let i = 0; i < 3; i++) middle[i] += first[3 * p + i] / 1000 / total;
    });
    inside.forEach((member, p) => {
      if (member)
        reached = Math.max(
          reached,
          Math.hypot(...middle.map((m, i) => first[3 * p + i] / 1000 - m)),
        );
    });
    return { total, across: (2 * reached) / HUBBLE };
  }, [fits, loaded, reach]);

  const shapeList = fits && (
    <ul className="shapes">
      {fits.shapes.map((item) => (
        <li key={item.key}>
          <button
            type="button"
            aria-pressed={item.key === shapeKey}
            onClick={() => setShapeKey(item.key)}
          >
            <span>
              {item.label}
              {item.key === used.shape && <small>Used by the project</small>}
            </span>
            <span>{Math.round(item.region.volume / HUBBLE ** 3).toLocaleString('en')}</span>
            <span>{Number.isFinite(item.nearest) ? item.nearest.toFixed(2) : 'over 2.8'}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  const picker = (
    <label className="halo-picker">
      Halo
      <select value={haloId} onChange={(event) => choose(Number(event.target.value))}>
        {method.halos.map(({ id }) => (
          <option key={id} value={id}>
            Cat-{id}
          </option>
        ))}
      </select>
    </label>
  );

  const current = levels.find(({ lx }) => lx === level) ?? levels[0];
  const inRegion = fit ? fit.region.volume * (2 ** level / 100) ** 3 : 0;
  const panels: Record<Stage, ReactNode> = {
    parent: (
      <>
        <p>
          The project began with one large, coarse simulation, big enough to contain thousands of
          halos like the Milky Way&apos;s. Drag to turn it, and move the slider to watch the cosmic
          web form.
        </p>
        <Facts
          items={[
            ['Width', '149 Mpc (100 Mpc/h)'],
            [
              'Particles',
              <>
                1,024<sup>3</sup>
              </>,
            ],
            [
              'Particle mass',
              <>
                1.22 × 10<sup>8</sup> M<sub>☉</sub>
              </>,
            ],
            ['Starts at', 'Redshift 127'],
          ]}
        />
      </>
    ),
    choose: (
      <>
        <p>
          The parent held 6,564 halos of 0.7 to 3 trillion Suns. Removing those near a cluster or a
          comparable partner left 2,122. These are the first 24 chosen. Select a circle, or use the
          list.
        </p>
        {picker}
        <Facts
          items={[
            [
              'Virial mass',
              <>
                {paper.mass.toFixed(2)} × 10<sup>12</sup> M<sub>☉</sub>
              </>,
            ],
            ['Virial radius', `${Math.round(paper.radius)} kpc`],
            [
              'Half its mass by',
              <>
                <i>z</i> = {paper.halfMass.toFixed(2)}
              </>,
            ],
            ['Parent halo ID', halo.name],
          ]}
        />
      </>
    ),
    trace: (
      <>
        <p>
          To simulate a halo again, you need to know where its matter came from. These are the
          particles around Cat-{haloId} today, followed back to the start. The patch they filled is
          called the Lagrangian volume.
        </p>
        {picker}
        <div className="choice" role="group" aria-label="Particles to follow">
          <span>Within</span>
          {([4, 5] as const).map((n) => (
            <button key={n} type="button" aria-pressed={reach === n} onClick={() => setReach(n)}>
              {n} radii
            </button>
          ))}
        </div>
        {patch && (
          <Facts
            items={[
              ['Particles followed', patch.total.toLocaleString('en')],
              ['Across today', `${((2 * reach * paper.radius) / 1000).toFixed(1)} Mpc`],
              ['Across at the start', `${patch.across.toFixed(0)} Mpc (comoving)`],
            ]}
          />
        )}
      </>
    ),
    enclose: (
      <>
        <p>
          The patch is ragged, so it is wrapped in a simple shape. A closer fit leaves less empty
          space to simulate, but leaves less room for error. Each shape here holds everything within{' '}
          {used.reach} radii of Cat-{haloId}
          {used.grow > 1 && `, then is made ${Math.round((used.grow - 1) * 100)}% wider`}.
        </p>
        {picker}
        <div className="shape-head">
          <span>Shape</span>
          <span>
            Volume (Mpc<sup>3</sup>)
          </span>
          <span>Clear (Mpc)</span>
        </div>
        {shapeList}
      </>
    ),
    levels: (
      <>
        <p>
          Inside the region, every parent particle is split into eight lighter ones, again and again.
          Outside, particles stay heavy. The cube holds one parent particle&apos;s share of space.
        </p>
        <div className="choice" role="group" aria-label="Resolution level">
          {levels.map(({ lx }) => (
            <button key={lx} type="button" aria-pressed={level === lx} onClick={() => setLevel(lx)}>
              LX{lx}
            </button>
          ))}
        </div>
        <Facts
          items={[
            ['Per parent particle', (8 ** (level - 10)).toLocaleString('en')],
            [
              'Particle mass',
              <>
                {current.mass} M<sub>☉</sub>
              </>,
            ],
            ['Force softening', `${current.softening} pc/h`],
            [`Inside Cat-${haloId}'s region`, fit ? `About ${short(inRegion)}` : ''],
          ]}
        />
        {level > 10 ? (
          <figure>
            <Image
              src={`/img/docs/Cat1_LX${level}.jpg`}
              alt={`Dark matter around Cat-1 at LX${level}`}
              width={387}
              height={400}
              unoptimized
            />
            <figcaption>Cat-1 from the project&apos;s LX{level} run.</figcaption>
          </figure>
        ) : (
          <p>This is the parent&apos;s own resolution.</p>
        )}
      </>
    ),
    contamination: (
      <>
        <p>
          As the halo grows, heavy particles from outside the region (blue) can drift in. If they
          reach it, they distort the result. This is contamination. The dashed circle marks how close
          the nearest one gets. Blue dots drawn inside it are in front of or behind that sphere.
        </p>
        {picker}
        <label className="halo-picker">
          Shape
          <select value={shapeKey} onChange={(event) => setShapeKey(event.target.value as ShapeKey)}>
            {shapes.map(({ key, label }) => (
              <option key={key} value={key}>
                {label}
                {key === used.shape ? ' (used)' : ''}
              </option>
            ))}
          </select>
        </label>
        <h3>Clear distance in the project&apos;s runs of Cat-{haloId}</h3>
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
          The halo itself has a radius of {(paper.radius / 1000).toFixed(2)} Mpc. The team aimed for
          about 1 Mpc of clear space at the highest resolution.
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
          aria-label={`${stages[index].title}. Use the arrow keys to turn the view.`}
          onKeyDown={(event) => {
            const step = {
              ArrowLeft: [-0.1, 0],
              ArrowRight: [0.1, 0],
              ArrowUp: [0, 0.1],
              ArrowDown: [0, -0.1],
            }[event.key];
            if (!step) return;
            event.preventDefault();
            turn(step[0], step[1]);
          }}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            hands.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            moved.current = 0;
          }}
          onPointerMove={(event) => {
            const old = hands.current.get(event.pointerId);
            if (!old) return;
            const all = hands.current;
            const spread = () => {
              const [p, q] = [...all.values()];
              return Math.hypot(p.x - q.x, p.y - q.y);
            };
            const before = all.size === 2 ? spread() : 0;
            const x = event.clientX - old.x;
            const y = event.clientY - old.y;
            moved.current += Math.abs(x) + Math.abs(y);
            all.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (all.size === 2 && before) zoom(spread() / before);
            else turn(x * 0.006, y * 0.006);
          }}
          onPointerUp={(event) => {
            hands.current.delete(event.pointerId);
            if (moved.current > 6 || stage !== 'choose') return;
            const box = event.currentTarget.getBoundingClientRect();
            const hit = scene.current?.pick(event.clientX - box.left, event.clientY - box.top) ?? -1;
            if (hit >= 0) choose(method.halos[hit].id);
          }}
          onPointerCancel={(event) => hands.current.delete(event.pointerId)}
        />
        <canvas ref={overlay} aria-hidden="true" />
        <div className="explorer-zoom">
          <button type="button" aria-label="Zoom in" onClick={() => zoom(1.35)}>
            +
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.35)}>
            −
          </button>
        </div>
        {(problem || !volume) && (
          <p className="explorer-note" role="status">
            {problem || 'Loading particles'}
          </p>
        )}
      </div>

      <div className="explorer-panel" key={stage}>
        <h2>{stages[index].title}</h2>
        {panels[stage]}
      </div>

      <div className="explorer-bar">
        <div className="explorer-time" data-idle={!timed || undefined}>
          <button
            type="button"
            disabled={!timed || !volume}
            onClick={() => {
              if (playing) return setPlaying(false);
              if (time === goal) setTime(LAST - goal);
              setPlaying(true);
            }}
          >
            {playing ? 'Pause' : stage === 'trace' ? 'Rewind' : 'Play'}
          </button>
          <label htmlFor="method-time">
            Redshift <output>{stage === 'choose' ? '0.0' : redshift}</output>
          </label>
          <input
            id="method-time"
            type="range"
            min={0}
            max={LAST}
            step={0.02}
            disabled={!timed}
            value={stage === 'choose' ? LAST : time}
            aria-valuetext={`Redshift ${redshift}`}
            onChange={(event) => {
              setPlaying(false);
              setTime(Number(event.target.value));
            }}
          />
        </div>
        <ol>
          {stages.map(({ key, title }, i) => (
            <li key={key}>
              <button
                type="button"
                aria-current={key === stage ? 'step' : undefined}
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
