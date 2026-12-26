'use client';

import { useState, type ReactNode } from 'react';
import type { ShotBox } from '@/lib/guide/shots';
import { cx } from '@/lib/cx';
import { LiveScreen } from './LiveScreen';

export interface ShotSpot {
  n: number;
  box: ShotBox | null;
  label: ReactNode;
}

/**
 * A screen in a drawn frame (docs/plans/guide.md, 5): a generic phone or
 * browser, the capture in the reader's colour mode or the app's own screen
 * (docs/plans/guide-live-screens.md), and numbered dots on the parts the list
 * beside it explains. Pointing at a line lights
 * its part up; the dots are decorative, the list carries the words.
 */
export function ShotFigure({
  device,
  width,
  height,
  show,
  alt,
  spots,
  caption,
  spotsLabel,
}: {
  device: 'phone' | 'desktop';
  width: number;
  height: number;
  /** The captures in both colour modes, or the address of the live screen. */
  show: { light: string; dark: string } | { live: string };
  alt: string;
  spots: ShotSpot[];
  caption?: ReactNode;
  spotsLabel: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const phone = device === 'phone';

  const picture =
    'live' in show ? (
      <LiveScreen src={show.live} width={width} height={height} alt={alt} />
    ) : (
      <>
        {/* Both captures share the box; CSS shows the one for the reader's mode (styles/guide.css). */}
        {/* eslint-disable-next-line @next/next/no-img-element -- static captures, sized and lazy; next/image would re-encode WebP already made for this */}
        <img
          src={show.light}
          alt={alt}
          width={width}
          height={height}
          loading="lazy"
          decoding="async"
          className="guide-shot-light block h-auto w-full"
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
        <img
          src={show.dark}
          alt={alt}
          width={width}
          height={height}
          loading="lazy"
          decoding="async"
          className="guide-shot-dark h-auto w-full"
        />
      </>
    );

  const screen = (
    <div className="relative">
      {picture}
      <div aria-hidden className="absolute inset-0">
        {spots.map(({ n, box }) =>
          box ? (
            <span
              key={n}
              className="guide-spot"
              data-active={active === n || undefined}
              data-dim={(active !== null && active !== n) || undefined}
              style={{
                insetInlineStart: `${box.x}%`,
                insetBlockStart: `${box.y}%`,
                inlineSize: `${box.w}%`,
                blockSize: `${box.h}%`,
              }}
              onPointerEnter={() => setActive(n)}
              onPointerLeave={() => setActive(null)}
            >
              <span className="guide-spot-dot">{n}</span>
            </span>
          ) : null,
        )}
      </div>
    </div>
  );

  return (
    <figure
      className={cx(
        'guide-figure my-8 flex flex-col items-center gap-5',
        phone && spots.length > 0 && 'sm:flex-row sm:items-center sm:gap-8',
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
      {spots.length || caption ? (
        <figcaption className="flex w-full max-w-md flex-col gap-3 self-stretch sm:self-center">
          {caption ? <p className="text-sm text-text-muted">{caption}</p> : null}
          {spots.length ? (
            <ol aria-label={spotsLabel} className="flex flex-col gap-2">
              {spots.map(({ n, label }) => (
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
