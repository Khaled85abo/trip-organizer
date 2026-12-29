'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import type { PartBox } from '@/lib/guide/scene';
import { LiveScreen } from './LiveScreen';

export interface ScreenPart {
  n: number;
  /** Its name in `content/guide-screens/screens.ts`; without one the list has the words only. */
  at: string | null;
  label: ReactNode;
}

/**
 * A screen in a drawn frame (docs/plans/guide.md, 5): a generic phone or
 * browser, the app's own screen in it (docs/plans/guide-live-screens.md), and
 * numbered dots on the parts the list beside it explains. The screen itself
 * tells where they are, so they fit every language. Pointing at a line lights
 * its part up; the dots are decorative, the list carries the words.
 */
export function ScreenFigure({
  device,
  width,
  height,
  src,
  alt,
  first,
  parts,
  caption,
  partsLabel,
}: {
  device: 'phone' | 'desktop';
  width: number;
  height: number;
  /** The live screen's address. */
  src: string;
  alt: string;
  /** The first screen of the page. */
  first?: boolean;
  parts: ScreenPart[];
  caption?: ReactNode;
  partsLabel: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [boxes, setBoxes] = useState<Record<string, PartBox>>({});
  const phone = device === 'phone';

  const screen = (
    <div className="relative">
      <LiveScreen
        src={src}
        width={width}
        height={height}
        alt={alt}
        first={first}
        onParts={setBoxes}
      />
      {/* The boxes are measured from the left in every language. */}
      <div aria-hidden dir="ltr" className="guide-spots">
        {parts.map(({ n, at }) => {
          const box = at ? boxes[at] : undefined;
          return box ? (
            <span
              key={n}
              className="guide-spot"
              data-active={active === n || undefined}
              data-dim={(active !== null && active !== n) || undefined}
              style={
                {
                  '--x': box.x,
                  '--y': box.y,
                  inlineSize: `${box.w}%`,
                  blockSize: `${box.h}%`,
                } as CSSProperties
              }
              onPointerEnter={() => setActive(n)}
              onPointerLeave={() => setActive(null)}
            >
              <span className="guide-spot-dot">{n}</span>
            </span>
          ) : null;
        })}
      </div>
    </div>
  );

  return (
    <figure
      className={cx(
        'guide-figure my-8 flex flex-col items-center gap-5',
        phone && parts.length > 0 && 'sm:flex-row sm:items-center sm:gap-8',
      )}
    >
      <div
        className={cx(
          'guide-frame shrink-0',
          phone ? 'guide-frame-phone w-[min(78vw,18.5rem)]' : 'guide-frame-browser w-full',
        )}
      >
        {phone ? null : (
          <div aria-hidden className="guide-browser-bar">
            <span />
            <span />
            <span />
          </div>
        )}
        <div className="guide-frame-screen">{screen}</div>
      </div>
      {parts.length || caption ? (
        <figcaption className="flex w-full max-w-md flex-col gap-3 self-stretch sm:self-center">
          {caption ? <p className="text-sm text-text-muted">{caption}</p> : null}
          {parts.length ? (
            <ol aria-label={partsLabel} className="flex flex-col gap-2">
              {parts.map(({ n, label }) => (
                <li
                  key={n}
                  className="guide-spot-line"
                  data-active={active === n || undefined}
                  onPointerEnter={() => setActive(n)}
                  onPointerLeave={() => setActive(null)}
                >
                  <span aria-hidden className="guide-spot-dot guide-spot-dot-static">
                    {n}
                  </span>
                  <span className="min-w-0 pt-0.5">{label}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
