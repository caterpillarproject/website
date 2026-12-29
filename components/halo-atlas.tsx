'use client';

import Image from 'next/image';
import { useState } from 'react';
import { halos, type Halo } from '@/lib/halos';
import { Typeset } from './typeset';

const orders: { label: string; compare: (a: Halo, b: Halo) => number }[] = [
  { label: 'Name', compare: (a, b) => a.id - b.id },
  { label: 'Mass', compare: (a, b) => b.mass - a.mass },
  { label: 'Formation redshift', compare: (a, b) => b.halfMass - a.halfMass },
];

/** All 24 published halos beside the parent volume. Choosing a halo marks where it came from. */
export function HaloAtlas({
  maths,
}: {
  maths: Record<'mvir' | 'rvir' | 'zform' | 'unit', string>;
}) {
  const [selected, setSelected] = useState(halos[0]);
  const [order, setOrder] = useState(orders[0]);

  return (
    <div className="atlas">
      <div className="atlas-parent">
        <div className="atlas-map">
          <Image
            src="/img/halos/parent-volume.jpg"
            alt="Dark matter in the parent volume, with a square around each of the 24 halos"
            width={1061}
            height={1096}
            sizes="(max-width: 900px) 100vw, 460px"
          />
          <span className="atlas-mark" style={{ left: `${selected.x}%`, top: `${selected.y}%` }}>
            <span className={selected.x > 75 ? 'left' : undefined}>Cat-{selected.id}</span>
          </span>
        </div>
        <dl aria-live="polite">
          <div>
            <dt>Halo</dt>
            <dd>Cat-{selected.id}</dd>
          </div>
          <div>
            <dt>
              <Typeset html={maths.mvir} />
            </dt>
            <dd>
              {selected.mass.toFixed(2)} <Typeset html={maths.unit} />
            </dd>
          </div>
          <div>
            <dt>
              <Typeset html={maths.rvir} />
            </dt>
            <dd>{Math.round(selected.radius)} kpc</dd>
          </div>
          <div>
            <dt>
              <Typeset html={maths.zform} />
            </dt>
            <dd>
              {selected.halfMass.toFixed(2)}
            </dd>
          </div>
        </dl>
      </div>
      <div>
        <div className="atlas-order" role="group" aria-label="Order halos by">
          <span>Order by</span>
          {orders.map((option) => (
            <button
              key={option.label}
              type="button"
              aria-pressed={option === order}
              onClick={() => setOrder(option)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <ul className="atlas-grid">
          {halos.toSorted(order.compare).map((halo) => (
            <li key={halo.id}>
              <button
                type="button"
                aria-pressed={halo === selected}
                onClick={() => setSelected(halo)}
                onMouseEnter={() => setSelected(halo)}
                onFocus={() => setSelected(halo)}
              >
                <Image
                  src={`/img/halos/cat-${halo.id}.jpg`}
                  alt=""
                  width={216}
                  height={216}
                  unoptimized
                />
                Cat-{halo.id}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
