'use client';

import { type ReactNode, memo, useEffect, useMemo, useRef, useState } from 'react';
import { Typeset } from './typeset';

export type Point = [number, number];
/** A gap marks bins with no subhalos, which have no logarithm. */
export type Curve = (Point | null)[];

export interface Series {
  key: string;
  /** Halo this curve belongs to; reference curves have none. */
  halo?: number;
  name: string;
  curve: Curve;
  colour: string;
  dashed?: boolean;
  /** Below this x the curve is not converged and is drawn faint. */
  from?: number;
}

export interface Axis {
  domain: [number, number];
  /** Values on a log axis are already log10. */
  log?: boolean;
  ticks?: number[];
  /** Typeset label. */
  label: string;
}

const EDGE = { left: 62, right: 18, top: 12, bottom: 48 };

export function Value({ value, log }: { value: number; log?: boolean }) {
  if (!log) return <>{value.toFixed(2)}</>;
  if (value >= -2 && value < 4) return <>{Number((10 ** value).toPrecision(3)).toLocaleString('en')}</>;
  let power = Math.floor(value);
  let front = (10 ** (value - power)).toFixed(2);
  if (front === '10.00') [front, power] = ['1.00', power + 1];
  return (
    <>
      {front} × 10<sup>{String(power).replace('-', '−')}</sup>
    </>
  );
}

const Lines = memo(function Lines({
  series,
  path,
  dots,
}: {
  series: Series[];
  path: (curve: Curve) => string;
  dots: boolean;
}) {
  return series.map((item) => (
    <Mark key={item.key} item={item} path={path} dots={dots} width={item.halo ? 1.5 : 2.25} />
  ));
});

function Mark({
  item,
  path,
  dots,
  width,
  colour = item.colour,
}: {
  item: Series;
  path: (curve: Curve) => string;
  dots: boolean;
  width: number;
  colour?: string;
}) {
  if (dots) {
    const [x, y] = path(item.curve).slice(1).split(',').map(parseFloat);
    return (
      <circle
        cx={x}
        cy={y}
        r={width + 3.5}
        fill={item.dashed ? 'var(--space)' : colour}
        stroke={item.dashed ? colour : 'var(--space)'}
        strokeWidth={item.dashed ? 2 : 1}
      />
    );
  }
  const { from } = item;
  const line = { fill: 'none', stroke: colour, strokeLinejoin: 'round' as const, strokeLinecap: item.dashed ? ('butt' as const) : ('round' as const) };
  const dash = item.dashed ? '6 4' : undefined;
  if (from === undefined)
    return <path d={path(item.curve)} {...line} strokeWidth={width} strokeDasharray={dash} />;
  return (
    <>
      <path
        d={path(item.curve.filter((p) => p && p[0] <= from + 0.02))}
        {...line}
        strokeWidth={width * 0.6}
        opacity={0.5}
      />
      <path
        d={path(item.curve.filter((p) => p && p[0] >= from - 0.02))}
        {...line}
        strokeWidth={width}
        strokeDasharray={dash}
      />
    </>
  );
}

/** One figure panel. Pointing at a curve reports its halo, so that every panel can mark it. */
export function Plot({
  label,
  x,
  y,
  series,
  dots = false,
  active,
  onHover,
  onPick,
  back,
  top,
}: {
  label: string;
  x: Axis;
  y: Axis;
  series: Series[];
  dots?: boolean;
  active: number | null;
  onHover: (halo: number | null) => void;
  onPick: (halo: number) => void;
  /** Drawn behind the curves. */
  back?: (at: (p: Point) => Point) => ReactNode;
  /** Second scale along the top edge. */
  top?: { at: number; text: string }[];
}) {
  const frame = useRef<HTMLDivElement>(null);
  const clip = `plot-${label.replace(/\W+/g, '-')}`;
  const [width, setWidth] = useState(0);
  const [probe, setProbe] = useState<{ key: string; at: Point } | null>(null);

  useEffect(() => {
    if (!frame.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  const height = Math.round(Math.max(290, Math.min(430, width * 0.74)));
  const edgeTop = top ? 28 : EDGE.top;
  const at = useMemo(() => {
    const [x0, x1] = x.domain;
    const [y0, y1] = y.domain;
    const w = width - EDGE.left - EDGE.right;
    const h = height - edgeTop - EDGE.bottom;
    return ([px, py]: Point): Point => [
      EDGE.left + ((px - x0) / (x1 - x0)) * w,
      edgeTop + ((y1 - py) / (y1 - y0)) * h,
    ];
  }, [edgeTop, height, width, x, y]);
  const path = useMemo(
    () => (curve: Curve) => {
      let pen = 'M';
      let out = '';
      for (const [i, p] of curve.entries()) {
        if (!p) {
          pen = 'M';
          continue;
        }
        const [px, py] = at(p);
        out += `${pen}${px.toFixed(1)},${py.toFixed(1)}`;
        // a bin with empty neighbours shows as a dot
        if (pen === 'M' && !curve[i + 1]) out += 'h0.01';
        pen = 'L';
      }
      return out;
    },
    [at],
  );

  const ticks = ({ domain: [lo, hi], log, ticks: given }: Axis) =>
    given ??
    Array.from({ length: Math.floor(hi + 1e-6) - Math.ceil(lo - 1e-6) + 1 }, (_, i) => Math.ceil(lo - 1e-6) + i).filter(
      (v) => !log || hi - lo <= 7 || v % 2 === 0,
    );
  const minor = ({ domain: [lo, hi], log }: Axis) =>
    log
      ? Array.from({ length: Math.ceil(hi) - Math.floor(lo) }, (_, i) => Math.floor(lo) + i)
          .flatMap((v) => [2, 3, 4, 5, 6, 7, 8, 9].map((n) => v + Math.log10(n)))
          .filter((v) => v > lo && v < hi)
      : [];
  const text = (v: number, axis: Axis) =>
    axis.log ? (
      <>
        10
        <tspan dy="-6" fontSize="10">
          {String(v).replace('-', '−')}
        </tspan>
      </>
    ) : (
      String(Number(v.toFixed(2))).replace('-', '−')
    );

  /** The curve nearest to the pointer, if any is close. */
  const find = (event: { clientX: number; clientY: number }) => {
    const box = frame.current?.getBoundingClientRect();
    if (!box) return null;
    const mx = event.clientX - box.left;
    const my = event.clientY - box.top;
    let best: { item: Series; at: Point } | null = null;
    let least = 28;
    for (const item of series) {
      let last: { p: Point; q: Point } | null = null;
      for (const p of item.curve) {
        if (!p) {
          last = null;
          continue;
        }
        const q = at(p);
        const from: { p: Point; q: Point } = last ?? { p, q };
        const [dx, dy] = [q[0] - from.q[0], q[1] - from.q[1]];
        const along = dx * dx + dy * dy;
        const t = along
          ? Math.max(0, Math.min(1, ((mx - from.q[0]) * dx + (my - from.q[1]) * dy) / along))
          : 0;
        const away = Math.hypot(from.q[0] + t * dx - mx, from.q[1] + t * dy - my);
        if (away < least) {
          least = away;
          best = {
            item,
            at: [from.p[0] + t * (p[0] - from.p[0]), from.p[1] + t * (p[1] - from.p[1])],
          };
        }
        last = { p, q };
      }
    }
    return best;
  };

  const marked = series.filter((item) => item.halo !== undefined && item.halo === active);
  const probed = probe && series.find((item) => item.key === probe.key);
  const [tipX, tipY] = probe ? at(probe.at) : [0, 0];
  const [left, bottom] = at([x.domain[0], y.domain[0]]);
  const [right, ceiling] = at([x.domain[1], y.domain[1]]);

  return (
    <div className="plot" ref={frame} style={{ height: width ? height : undefined }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={label}
          onPointerMove={(event) => {
            const hit = find(event);
            setProbe(hit && { key: hit.item.key, at: hit.at });
            onHover(hit?.item.halo ?? null);
          }}
          onPointerLeave={() => {
            setProbe(null);
            onHover(null);
          }}
          onClick={(event) => {
            const halo = find(event)?.item.halo;
            if (halo) onPick(halo);
          }}
        >
          <clipPath id={clip}>
            <rect x={left} y={ceiling} width={right - left} height={bottom - ceiling} />
          </clipPath>
          <g className="plot-grid">
            {ticks(x).map((v) => {
              const [px] = at([v, 0]);
              return (
                <g key={v}>
                  <line x1={px} x2={px} y1={bottom} y2={ceiling} />
                  <text x={px} y={bottom + 18} textAnchor="middle">
                    {text(v, x)}
                  </text>
                </g>
              );
            })}
            {ticks(y).map((v) => {
              const [, py] = at([0, v]);
              return (
                <g key={v}>
                  <line x1={left} x2={right} y1={py} y2={py} />
                  <text x={left - 8} y={py + 4} textAnchor="end">
                    {text(v, y)}
                  </text>
                </g>
              );
            })}
            {top?.map((tick) => {
              const [px] = at([tick.at, 0]);
              return (
                <g key={tick.text}>
                  <line className="tick" x1={px} x2={px} y1={ceiling} y2={ceiling + 5} />
                  <text x={px} y={ceiling - 8} textAnchor="middle">
                    {tick.text}
                  </text>
                </g>
              );
            })}
          </g>
          <g className="plot-minor">
            {minor(x).map((v) => {
              const [px] = at([v, 0]);
              return <line key={v} x1={px} x2={px} y1={bottom} y2={bottom - 4} />;
            })}
            {minor(y).map((v) => {
              const [, py] = at([0, v]);
              return <line key={v} x1={left} x2={left + 4} y1={py} y2={py} />;
            })}
          </g>
          <g clipPath={`url(#${clip})`}>
            {back?.(at)}
            <g className="plot-lines" opacity={marked.length ? 0.4 : 1}>
              <Lines series={series} path={path} dots={dots} />
            </g>
            {marked.map((item) => (
              <Mark
                key={item.key}
                item={item}
                path={path}
                dots={dots}
                width={3}
                colour="var(--halo)"
              />
            ))}
          </g>
          <rect className="plot-frame" x={left} y={ceiling} width={right - left} height={bottom - ceiling} />
          {probed && !dots && <circle cx={tipX} cy={tipY} r={4.5} fill="#fff" stroke="var(--space)" strokeWidth={2} />}
        </svg>
      )}
      <span className="plot-x">
        <Typeset html={x.label} />
      </span>
      <span className="plot-y">
        <Typeset html={y.label} />
      </span>
      {probe && probed && (
        <span
          className="plot-tip"
          style={{
            top: Math.max(4, tipY - 74),
            ...(tipX > width / 2 ? { right: width - tipX + 12 } : { left: tipX + 12 }),
          }}
        >
          <b>{probed.name}</b>
          <span>
            <Typeset html={x.label} /> <Value value={probe.at[0]} log={x.log} />
          </span>
          <span>
            <Typeset html={y.label} /> <Value value={probe.at[1]} log={y.log} />
          </span>
        </span>
      )}
    </div>
  );
}
