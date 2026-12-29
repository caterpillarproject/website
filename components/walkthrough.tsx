'use client';

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COLOURS } from '@/lib/colours';
import {
  A0,
  BASE,
  type Clump,
  type Job,
  type Region,
  type Run,
  STEPS,
  findHalos,
  inRegion,
  isCandidate,
  nearest,
  traceBack,
} from './zoom';

const SIZE = 640;
const BOX = { x: 0.5, y: 0.5, width: 1 };

const stages: { title: string; text: ReactNode }[] = [
  {
    title: 'Start with the early universe',
    text: (
      <>
        <p>
          The young universe was almost perfectly smooth. The parent simulation began with 1,024
          <sup>3</sup> particles in a box 100 Mpc/<i>h</i> wide, at redshift 127. A code called
          MUSIC nudged each one slightly, following the ripples expected from the Planck
          satellite&apos;s measurements.
        </p>
        <p>The ripples are shown here with their contrast greatly exaggerated.</p>
      </>
    ),
  },
  {
    title: 'Let gravity work',
    text: (
      <p>
        Denser patches pull in their surroundings, and a web of filaments and halos grows. Each
        parent particle weighed about 120 million Suns, so a halo like the Milky Way&apos;s held
        roughly 10,000. That is enough to find it, but too few to see its small companions.
      </p>
    ),
  },
  {
    title: 'Choose a halo',
    text: (
      <>
        <p>
          The parent held 6,564 halos of 0.7 to 3 trillion Suns. Those near a galaxy cluster or a
          partner of comparable size were set aside, leaving 2,122 candidates.
        </p>
        <p>Pink circles pass a similar test here. Choose one to simulate again.</p>
      </>
    ),
  },
  {
    title: 'Trace it back',
    text: (
      <p>
        Every particle within four or five radii of the halo is followed back to the start. The
        patch they came from is often ragged, so the team compared 11 ways of enclosing it, in 264
        test runs. Most halos used a slightly enlarged ellipsoid, as drawn here.
      </p>
    ),
  },
  {
    title: 'Add detail where it matters',
    text: (
      <p>
        That patch is refilled with lighter particles, carrying finer ripples the parent could not
        hold. The rest of the box stays coarse, but still supplies the right gravity. At the highest
        resolution, 4,096 particles replaced each original one. Here it is 16.
      </p>
    ),
  },
  {
    title: 'Run it again',
    text: (
      <p>
        The same halo forms in the same place, now with far more structure. At full resolution each
        halo took 150,000 to 300,000 processor hours on the Stampede supercomputer. Switch between
        the two runs to compare them.
      </p>
    ),
  },
  {
    title: 'Find and link the halos',
    text: (
      <p>
        Each run saved 320 snapshots. An improved version of ROCKSTAR found the halos in every one,
        around 20,000 smaller ones inside each main halo, and Consistent-Trees linked them into
        family histories. A much simpler finder draws the circles here.
      </p>
    ),
  },
];
const [RIPPLES, PARENT, CHOOSE, TRACE, REFINE, RERUN, LINK] = stages.keys();

interface View {
  x: number;
  y: number;
  width: number;
}

/** Receives one run from the worker, a frame at a time. */
function useRun(job: Job | null) {
  const run = useRef<Run>({ levels: new Uint8Array(), frames: [] });
  const field = useRef<Float32Array | null>(null);
  const [ready, setReady] = useState<{ job: Job | null; step: number }>({ job: null, step: -1 });
  useEffect(() => {
    if (!job) return;
    const worker = new Worker(new URL('./zoom.worker.ts', import.meta.url), { type: 'module' });
    run.current = { levels: new Uint8Array(), frames: [] };
    worker.onmessage = ({ data }) => {
      if (data.type === 'field') field.current = data.field;
      else if (data.type === 'particles') run.current.levels = data.levels;
      else {
        run.current.frames[data.step] = data.at;
        setReady({ job, step: data.step });
        if (data.step === STEPS) worker.terminate();
      }
    };
    worker.postMessage(job);
    return () => worker.terminate();
  }, [job]);
  // progress of an earlier job does not count
  return { run, field, ready: job && ready.job === job ? ready.step : -1 };
}

function blur(from: Float32Array, to: Float32Array, r: number, stride: number, gap: number) {
  for (let line = 0; line < SIZE; line++) {
    const o = line * gap;
    let sum = 0;
    for (let i = 0; i <= r; i++) sum += from[o + i * stride];
    for (let i = 0; i < SIZE; i++) {
      to[o + i * stride] = sum / (2 * r + 1);
      if (i + r + 1 < SIZE) sum += from[o + (i + r + 1) * stride];
      if (i >= r) sum -= from[o + (i - r) * stride];
    }
  }
}

/** Draws density on the paper's logarithmic scale. Each particle is spread over its own share of space. */
function drawDensity(context: CanvasRenderingContext2D, run: Run, step: number, view: View) {
  const at = run.frames[step];
  if (!at) return;
  const total = new Float32Array(SIZE * SIZE);
  const spare = new Float32Array(SIZE * SIZE);
  const scale = SIZE / view.width;
  for (let level = 0; level < 3; level++) {
    if (!run.levels.includes(level)) continue;
    const layer = new Float32Array(SIZE * SIZE);
    const mass = (scale / BASE) ** 2 / 4 ** level;
    for (let p = 0; p < run.levels.length; p++) {
      if (run.levels[p] !== level) continue;
      const x = (nearest(at[2 * p] / 65536 - view.x) + view.width / 2) * scale;
      const y = (nearest(at[2 * p + 1] / 65536 - view.y) + view.width / 2) * scale;
      if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) layer[(y | 0) * SIZE + (x | 0)] += mass;
    }
    const r = Math.max(1, Math.round((scale / BASE / 2 ** level) * 0.3));
    for (let pass = 0; pass < 2; pass++) {
      blur(layer, spare, r, 1, SIZE);
      blur(spare, layer, r, SIZE, 1);
    }
    for (let p = 0; p < total.length; p++) total[p] += layer[p];
  }
  const image = context.createImageData(SIZE, SIZE);
  const out = new Uint32Array(image.data.buffer);
  for (let p = 0; p < out.length; p++)
    out[p] = COLOURS[Math.min(255, 38 * Math.log2(1 + total[p] * 1.3)) | 0];
  context.putImageData(image, 0, 0);
}

function drawRipples(context: CanvasRenderingContext2D, field: Float32Array) {
  const side = Math.sqrt(field.length);
  const image = context.createImageData(SIZE, SIZE);
  const out = new Uint32Array(image.data.buffer);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const value = field[(((y * side) / SIZE) | 0) * side + (((x * side) / SIZE) | 0)];
      out[y * SIZE + x] = COLOURS[Math.max(0, Math.min(255, 95 + value * 18)) | 0];
    }
  }
  context.putImageData(image, 0, 0);
}

export function Walkthrough() {
  const figure = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>(BOX);
  const still = useRef(false);
  const [parentJob, setParentJob] = useState<Job | null>(null);
  const [stage, setStage] = useState(RIPPLES);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [picked, setPicked] = useState(0);
  const [fine, setFine] = useState(true);

  // wait until the figure is on screen, so it does not compete with the first one
  useEffect(() => {
    still.current = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setParentJob({ seed: 1, region: null });
    });
    if (figure.current) observer.observe(figure.current);
    return () => observer.disconnect();
  }, []);

  const { run: parent, field, ready: parentReady } = useRun(parentJob);
  const [found, setFound] = useState<{
    job: Job | null;
    halos: Clump[];
    choices: (Clump & { members: number[]; region: Region; job: Job })[];
  }>({ job: null, halos: [], choices: [] });

  useEffect(() => {
    if (!parentJob || parentReady < STEPS) return;
    const { halos } = findHalos(parent.current, STEPS, BASE * 2, 12);
    const traced = halos
      .filter((halo) => isCandidate(halo, halos))
      .map((halo) => {
        const { members, region } = traceBack(parent.current, halo);
        return { ...halo, members, region, job: { seed: parentJob.seed, region } };
      })
      .sort((a, b) => a.region.a * a.region.b - b.region.a * b.region.b);
    // very large regions take too long to run again, which limited the real project too
    const small = traced.filter(({ region }) => Math.PI * region.a * region.b < 0.25);
    const choices = (small.length ? small : traced.slice(0, 1)).sort((a, b) => b.mass - a.mass);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- derived once from worker output
    setFound({ job: parentJob, halos, choices });
  }, [parent, parentJob, parentReady]);

  const current = found.job === parentJob ? found : null;
  const halo = current?.choices[picked] ?? null;
  const { run: zoom, ready: zoomReady } = useRun(stage >= TRACE && halo ? halo.job : null);

  const timed = stage === PARENT || stage === TRACE || stage === RERUN || stage === LINK;
  const usesZoom = stage === LINK || (stage === RERUN && fine);
  const ready = stage === RERUN || stage === LINK ? zoomReady : parentReady;
  const end = stage === TRACE ? 0 : STEPS;
  const shown =
    stage === CHOOSE ? STEPS : stage === RIPPLES || stage === REFINE ? 0 : Math.min(frame, ready);

  const linked = useMemo(
    () =>
      stage === LINK && shown >= 0 && zoomReady >= shown
        ? findHalos(zoom.current, shown, BASE * 4, 3)
        : null,
    [stage, shown, zoomReady, zoom],
  );

  const paint = useCallback(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const { x, y, width } = view.current;
    const scale = SIZE / width;
    const place = (px: number, py: number) => [
      (nearest(px - x) + width / 2) * scale,
      (nearest(py - y) + width / 2) * scale,
    ];
    const circle = (clump: Clump, colour: string, line: number) => {
      const [cx, cy] = place(clump.x, clump.y);
      context.strokeStyle = colour;
      context.lineWidth = line;
      context.beginPath();
      context.arc(cx, cy, Math.max(4, clump.radius * scale), 0, 2 * Math.PI);
      context.stroke();
    };

    if (stage === RIPPLES) {
      if (field.current && parentReady >= 0) drawRipples(context, field.current);
      return;
    }

    if (stage === REFINE) {
      const { levels, frames } = zoom.current;
      context.fillStyle = '#030814';
      context.fillRect(0, 0, SIZE, SIZE);
      if (zoomReady < 0) return;
      const colours = ['#3f86bd', '#a795c4', '#ee94ba'];
      for (let p = 0; p < levels.length; p++) {
        const [px, py] = place(frames[0][2 * p] / 65536, frames[0][2 * p + 1] / 65536);
        if (px < 0 || py < 0 || px > SIZE || py > SIZE) continue;
        const dot = [3.4, 2.2, 1.3][levels[p]];
        context.fillStyle = colours[levels[p]];
        context.fillRect(px - dot / 2, py - dot / 2, dot, dot);
      }
      return;
    }

    if (shown < 0) return;
    drawDensity(context, usesZoom ? zoom.current : parent.current, shown, view.current);

    if (stage === CHOOSE && current) {
      for (const clump of current.halos) if (clump.mass > 60) circle(clump, '#ffffff59', 1);
      for (const clump of current.choices) circle(clump, '#ee94ba', 2);
      if (halo) circle({ ...halo, radius: halo.radius + 8 / scale }, '#ffffff', 2.5);
    }

    if (stage === TRACE && halo) {
      const at = parent.current.frames[shown];
      context.fillStyle = '#ffd3e4';
      for (const p of halo.members) {
        const [px, py] = place(at[2 * p] / 65536, at[2 * p + 1] / 65536);
        context.fillRect(px - 1.25, py - 1.25, 2.5, 2.5);
      }
      if (shown === 0) {
        const { region } = halo;
        const [cx, cy] = place(region.x, region.y);
        context.strokeStyle = '#ffffff';
        context.lineWidth = 2.5;
        context.beginPath();
        context.ellipse(cx, cy, region.a * scale, region.b * scale, region.angle, 0, 2 * Math.PI);
        context.stroke();
      }
    }

    if (linked) {
      for (const clump of linked.halos) if (clump.mass > 4) circle(clump, '#ffffffb3', 1.5);
      for (const clump of linked.inner) circle({ ...clump, radius: 0.0025 }, '#ffffff', 1);
    }
  }, [current, field, halo, linked, parent, parentReady, shown, stage, usesZoom, zoom, zoomReady]);

  useEffect(() => paint(), [paint]);

  // glide between the whole box and the close-up
  const latest = useRef(paint);
  useEffect(() => {
    latest.current = paint;
  }, [paint]);
  useEffect(() => {
    let target: View = BOX;
    if (halo && stage === TRACE) target = { x: halo.x, y: halo.y, width: 1 };
    if (halo && stage === REFINE)
      target = {
        x: halo.region.x,
        y: halo.region.y,
        width: Math.min(1, 2 * Math.max(halo.region.a, halo.region.b) + 0.16),
      };
    if (halo && stage > REFINE) target = { x: halo.x, y: halo.y, width: halo.radius * 9 };
    const from = view.current;
    const began = performance.now();
    let request = 0;
    const move = (now: number) => {
      const t = still.current ? 1 : Math.min(1, Math.max(0, (now - began) / 600));
      const eased = t * t * (3 - 2 * t);
      view.current = {
        x: from.x + nearest(target.x - from.x) * eased,
        y: from.y + nearest(target.y - from.y) * eased,
        width: from.width * (target.width / from.width) ** eased,
      };
      latest.current();
      if (t < 1) request = requestAnimationFrame(move);
    };
    request = requestAnimationFrame(move);
    return () => cancelAnimationFrame(request);
  }, [stage, halo]);

  useEffect(() => {
    if (!playing || !timed || shown < 0 || shown === end) return;
    const next = shown + Math.sign(end - shown);
    if (next > ready) return;
    const timer = setTimeout(() => setFrame(next), still.current ? 0 : 70);
    return () => clearTimeout(timer);
  }, [playing, stage, timed, shown, end, ready]);

  const go = (next: number) => {
    setStage(next);
    setFrame(next === TRACE ? STEPS : 0);
    setPlaying(true);
    setFine(true);
  };

  const waiting = stage >= RERUN ? zoomReady < STEPS : stage === REFINE ? zoomReady < 0 : false;
  const busy = parentReady < 0 || (stage === CHOOSE && !current) || waiting;
  const redshift = (1 / (A0 + (Math.max(0, shown) / STEPS) * (1 - A0)) - 1).toFixed(1);

  const closest = useMemo(() => {
    if (stage !== RERUN || zoomReady < STEPS || !halo) return null;
    const { levels, frames } = zoom.current;
    let distance = 1;
    for (let p = 0; p < levels.length; p++)
      if (levels[p] < 2)
        distance = Math.min(
          distance,
          Math.hypot(
            nearest(frames[STEPS][2 * p] / 65536 - halo.x),
            nearest(frames[STEPS][2 * p + 1] / 65536 - halo.y),
          ),
        );
    return (distance / halo.radius).toFixed(1);
  }, [halo, stage, zoom, zoomReady]);

  const count = useMemo(() => {
    if (!halo) return 0;
    let cells = 0;
    for (let j = 0; j < BASE; j++)
      for (let i = 0; i < BASE; i++)
        if (inRegion(halo.region, (i + 0.5) / BASE, (j + 0.5) / BASE)) cells++;
    return cells;
  }, [halo]);

  return (
    <div className="walk" ref={figure}>
      <div>
        <div className="walk-view">
          <canvas
            ref={canvas}
            width={SIZE}
            height={SIZE}
            role="img"
            aria-label={`Step ${stage + 1}: ${stages[stage].title}`}
            className={stage === CHOOSE ? 'pick' : undefined}
            onClick={(event) => {
              if (stage !== CHOOSE || !current?.choices.length) return;
              const box = event.currentTarget.getBoundingClientRect();
              const x = (event.clientX - box.left) / box.width;
              const y = (event.clientY - box.top) / box.height;
              const distance = (c: Clump) => Math.hypot(nearest(c.x - x), nearest(c.y - y));
              const { choices } = current;
              setPicked(
                choices.reduce(
                  (best, c, i) => (distance(c) < distance(choices[best]) ? i : best),
                  0,
                ),
              );
            }}
          />
          {busy && (
            <span className="walk-busy" role="status">
              {parentReady >= STEPS && stage > CHOOSE
                ? `Running the zoom: ${Math.round((Math.max(0, zoomReady) / STEPS) * 100)}%`
                : 'Running the parent'}
            </span>
          )}
        </div>
        <div className="walk-controls">
          {timed && (
            <>
              <label htmlFor="walk-time">
                Redshift <output>{redshift}</output>
              </label>
              <input
                id="walk-time"
                type="range"
                min={0}
                max={STEPS}
                value={Math.max(0, shown)}
                aria-valuetext={`Redshift ${redshift}`}
                onChange={(event) => {
                  setPlaying(false);
                  setFrame(Math.min(Number(event.target.value), Math.max(0, ready)));
                }}
              />
            </>
          )}
          {stage === RIPPLES && (
            <button
              type="button"
              onClick={() => {
                setPicked(0);
                setParentJob({ seed: Math.floor(Math.random() * 1e9), region: null });
              }}
            >
              Try different ripples
            </button>
          )}
          {stage === CHOOSE && current && (
            <>
              <span>
                Halo {picked + 1} of {current.choices.length}, {Math.round(halo?.mass ?? 0)}{' '}
                particles
              </span>
              <button
                type="button"
                onClick={() => setPicked((picked + 1) % current.choices.length)}
              >
                Next halo
              </button>
            </>
          )}
          {stage === REFINE && halo && (
            <span>
              {count.toLocaleString('en')} particles became {(count * 16).toLocaleString('en')}
            </span>
          )}
          {stage === RERUN && (
            <span className="walk-switch" role="group" aria-label="Run to show">
              <button type="button" aria-pressed={!fine} onClick={() => setFine(false)}>
                Parent
              </button>
              <button type="button" aria-pressed={fine} onClick={() => setFine(true)}>
                Zoom
              </button>
            </span>
          )}
        </div>
      </div>

      <div>
        <ol className="walk-steps">
          {stages.map(({ title, text }, index) => (
            <li key={title}>
              <button type="button" aria-expanded={index === stage} onClick={() => go(index)}>
                <span>{index + 1}</span>
                {title}
              </button>
              {index === stage && (
                <div>
                  {text}
                  {index === RERUN && closest && (
                    <p>
                      In this run, no coarse particle came within {closest} radii of the halo.
                      Keeping them away was a central goal of the real project.
                    </p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
        <div className="walk-next">
          <button type="button" disabled={stage === 0} onClick={() => go(stage - 1)}>
            Back
          </button>
          <button type="button" disabled={stage === LINK} onClick={() => go(stage + 1)}>
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
