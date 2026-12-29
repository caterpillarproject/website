'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { HeroScene } from './hero-scene';

/** The landing page's opening view: a halo forming in the cosmic web, behind the title. */
export function Hero({ children }: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const output = useRef<HTMLOutputElement>(null);
  const scene = useRef<HeroScene | null>(null);
  const label = useRef<(progress: number) => string>(() => '');
  const [state, setState] = useState<'loading' | 'ready' | 'picture'>('loading');
  const [playing, setPlaying] = useState(true);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    let open = true;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    // three.js and the particles arrive after the page itself is usable
    const start = async () => {
      if (connection?.saveData) throw new Error('saving data');
      const { HeroScene, redshiftAt } = await import('./hero-scene');
      if (!open || !canvas.current) return;
      const view = new HeroScene(canvas.current, still);
      scene.current = view;
      label.current = redshiftAt;
      const update = (progress: number) => {
        if (slider.current) slider.current.value = String(progress);
        if (output.current) output.current.value = redshiftAt(progress);
        if (progress === 1) setEnded(true);
      };
      view.onMove = update;
      if (still) {
        view.progress = 1;
        view.playing = false;
        setPlaying(false);
      }
      await view.fill(innerWidth < 800, () => open);
      if (!open) return;
      setEnded(view.progress === 1);
      setState('ready');
    };
    start().catch(() => {
      if (!open) return;
      scene.current?.dispose();
      scene.current = null;
      setState('picture');
    });
    return () => {
      open = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  // the controls only exist once the view is ready, so they start from its position
  useEffect(() => {
    if (state !== 'ready' || !scene.current) return;
    const { progress } = scene.current;
    if (slider.current) slider.current.value = String(progress);
    if (output.current) output.current.value = label.current(progress);
  }, [state]);

  const play = (next: boolean) => {
    if (scene.current) scene.current.playing = next;
    setPlaying(next);
  };

  return (
    <section className="hero" data-state={state}>
      <canvas
        ref={canvas}
        tabIndex={state === 'ready' ? 0 : -1}
        role="img"
        aria-label="Dark matter gathering into filaments and then a halo. Drag or use the arrow keys to turn the view."
        onKeyDown={(event) => {
          const by = {
            ArrowLeft: [-0.12, 0],
            ArrowRight: [0.12, 0],
            ArrowUp: [0, 0.1],
            ArrowDown: [0, -0.1],
          }[event.key];
          if (!by) return;
          event.preventDefault();
          scene.current?.turn(by[0], by[1]);
        }}
      />
      <div className="hero-text">{children}</div>
      {state === 'ready' && (
        <div className="hero-time">
          <button type="button" onClick={() => play(!playing)}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <label htmlFor="hero-time">
            Redshift <output ref={output}>63</output>
          </label>
          <input
            ref={slider}
            id="hero-time"
            type="range"
            min={0}
            max={1}
            step={0.002}
            defaultValue={0}
            aria-label="Time, from the early universe to today"
            onChange={(event) => {
              const progress = Number(event.target.value);
              if (!scene.current) return;
              scene.current.progress = progress;
              play(false);
              setEnded(progress === 1);
              if (output.current) output.current.value = label.current(progress);
            }}
          />
          {ended && (
            <button
              type="button"
              onClick={() => {
                if (scene.current) scene.current.progress = 0;
                setEnded(false);
                play(true);
              }}
            >
              Replay
            </button>
          )}
        </div>
      )}
    </section>
  );
}
