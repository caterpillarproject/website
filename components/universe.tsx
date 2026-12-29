'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { COLOURS } from '@/lib/colours';

interface Frame {
  a: number;
  image: Uint8Array;
}

const WIDTH = 1024;
const HEIGHT = 512;
const LAST = 72;

/** Grows a small cosmic web in the browser. See universe.worker.ts for the physics. */
export function Universe() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frames = useRef<Frame[]>([]);
  const [seed, setSeed] = useState(7);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    const worker = new Worker(new URL('./universe.worker.ts', import.meta.url), { type: 'module' });
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    frames.current = [];
    worker.onmessage = ({ data }) => {
      frames.current[data.step] = data;
      setReady(data.step);
      if (still) setStep(data.step);
      if (data.step === data.steps) worker.terminate();
    };
    worker.postMessage({ seed, perCell: innerWidth < 800 ? 1 : 2 });
    return () => worker.terminate();
  }, [seed]);

  const draw = useCallback((index: number) => {
    const frame = frames.current[index];
    const context = canvas.current?.getContext('2d');
    if (!frame || !context) return;
    const pixels = context.createImageData(WIDTH, HEIGHT);
    const out = new Uint32Array(pixels.data.buffer);
    for (let p = 0; p < out.length; p++) out[p] = COLOURS[frame.image[p]];
    context.putImageData(pixels, 0, 0);
  }, []);

  useEffect(() => draw(step), [draw, step, ready]);

  useEffect(() => {
    if (!playing || step >= LAST || step >= ready) return;
    const timer = setTimeout(() => setStep(step + 1), 70);
    return () => clearTimeout(timer);
  }, [playing, step, ready]);

  const a = 0.04 + (step / LAST) * 0.96;
  const redshift = (1 / a - 1).toFixed(1);

  return (
    <div className="universe">
      <div className="universe-view">
        <canvas
          ref={canvas}
          width={WIDTH}
          height={HEIGHT}
          role="img"
          aria-label="A simulated patch of universe, where matter gathers into filaments and dense halos"
        />
      </div>
      <div className="universe-controls">
        <label htmlFor="redshift">
          Redshift <output>{redshift}</output>
        </label>
        <input
          id="redshift"
          type="range"
          min={0}
          max={LAST}
          value={step}
          aria-valuetext={`Redshift ${redshift}`}
          onChange={(e) => {
            setPlaying(false);
            setStep(Math.min(Number(e.target.value), ready));
          }}
        />
        <button
          type="button"
          onClick={() => {
            setStep(0);
            setReady(0);
            setPlaying(true);
            setSeed(Math.floor(Math.random() * 1e9));
          }}
        >
          Grow another universe
        </button>
      </div>
    </div>
  );
}
