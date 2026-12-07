'use client';

import { Check } from 'lucide-react';
import { useId, useRef, useState, type CSSProperties } from 'react';
import { useOnScreen } from '@/components/art/useOnScreen';
import { cx } from '@/lib/cx';
import { APP_ICON_MEDALLION_SHARE, appIconSources, appIconSpec, type AppIconName } from './catalog';

/**
 * The guide's icon states (docs/05-design-system.md#icon-states):
 * - default: the icon on its medallion, a soft halo;
 * - active: brighter, a ring and a stronger halo in its colour, a little larger;
 * - completed: a green check badge;
 * - attention: a small warm badge, with a count if given, and livelier motion;
 * - disabled: desaturated, no halo, no motion.
 * State is never shown by the icon alone: the row or button around it says it in words.
 */
export type AppIconState = 'default' | 'active' | 'completed' | 'attention' | 'disabled';

/** The medallion's size: 24–48 px as the guide asks, 64 px for an empty state or a feature row. */
export const appIconSizes = { xs: 24, sm: 32, md: 40, lg: 48, xl: 64 } as const;
export type AppIconSize = keyof typeof appIconSizes;

/** A stable offset into the idle cycle, so icons on one screen take turns. */
function stagger(seed: string): number {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(hash) % 4800;
}

/**
 * A feature icon from the library (components/icons/catalog.ts): a glossy 3D
 * object on a frosted medallion, live while it is on screen.
 *
 * Decorative unless `label` is given, like the art bubbles: the text next to
 * it names the thing. The guide's one-shot cue (a pin's pulse, the bell's
 * wiggle, a confirmation's check) plays when `state` or `count` changes,
 * never on arrival.
 */
export function AppIcon({
  name,
  state = 'default',
  size = 'md',
  count,
  live = true,
  label,
  className,
}: {
  name: AppIconName;
  state?: AppIconState;
  size?: AppIconSize;
  /** With `attention`: a number on the badge (9+ above nine). */
  count?: number;
  /** Idle motion while on screen. Off for long, dense lists. */
  live?: boolean;
  /** Accessible name, when the icon stands alone. */
  label?: string;
  className?: string;
}) {
  const spec = appIconSpec(name);
  const ref = useRef<HTMLSpanElement>(null);
  const onScreen = useOnScreen(ref, live && state !== 'disabled');
  const id = useId();

  // A changed state replays the cue: remounting the art restarts its animation.
  const signal = `${state}:${count ?? ''}`;
  const [seen, setSeen] = useState(signal);
  const [plays, setPlays] = useState(0);
  if (seen !== signal) {
    setSeen(signal);
    setPlays((n) => n + 1);
  }

  const px = appIconSizes[size];
  const src = appIconSources(name);
  const style = {
    '--icon-size': `${px}px`,
    '--ai-delay': `${-stagger(id + name)}ms`,
  } as CSSProperties;

  return (
    <span
      ref={ref}
      className={cx('app-icon', className)}
      data-icon={name}
      data-state={state}
      data-tint={spec.tint}
      data-cue={spec.cue}
      data-idle={spec.idle}
      data-live={live ? (onScreen ? 'on' : 'off') : undefined}
      style={style}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <span key={plays} className="app-icon-art" data-play={plays > 0 ? '' : undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element -- static, pre-sized WebP from public/app-icons */}
        <img
          className="app-icon-img"
          src={src.large}
          srcSet={`${src.small} 96w, ${src.large} 192w`}
          sizes={`${Math.ceil(px / APP_ICON_MEDALLION_SHARE)}px`}
          width={192}
          height={192}
          alt=""
          decoding="async"
          loading="lazy"
          draggable={false}
        />
      </span>
      <span className="app-icon-fx" />
      {state === 'completed' ? (
        <span className="app-icon-check">
          <Check strokeWidth={4} />
        </span>
      ) : null}
      {state === 'attention' ? (
        <span className="app-icon-badge" data-count={count ? '' : undefined}>
          {count ? (count > 9 ? '9+' : count) : null}
        </span>
      ) : null}
    </span>
  );
}
