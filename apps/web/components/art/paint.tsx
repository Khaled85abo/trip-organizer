'use client';

import { useId, type ReactNode } from 'react';

/**
 * Helpers for the illustrated art (docs/05-design-system.md#components:
 * "themed illustrated icons per module type"). Every illustration is plain
 * SVG with gradients, so it stays sharp at any size and costs no request.
 * Gradient ids are unique per instance: the same art can appear many times on
 * a page, inside elements that are hidden at some breakpoints.
 */
export function useGradientIds<const K extends string>(keys: readonly K[]) {
  const base = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const ids = {} as Record<K, string>;
  const url = {} as Record<K, string>;
  for (const k of keys) {
    ids[k] = `${base}-${k}`;
    url[k] = `url(#${base}-${k})`;
  }
  return { ids, url };
}

type Stop = [offset: number, color: string, opacity?: number];

export function Linear({
  id,
  stops,
  x1 = 0,
  y1 = 0,
  x2 = 0,
  y2 = 1,
}: {
  id: string;
  stops: Stop[];
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
}) {
  return (
    <linearGradient id={id} x1={x1} y1={y1} x2={x2} y2={y2}>
      {stops.map(([offset, color, opacity], i) => (
        <stop key={i} offset={offset} stopColor={color} stopOpacity={opacity ?? 1} />
      ))}
    </linearGradient>
  );
}

export function Radial({
  id,
  stops,
  cx = 0.5,
  cy = 0.5,
  r = 0.5,
  fx,
  fy,
}: {
  id: string;
  stops: Stop[];
  cx?: number;
  cy?: number;
  r?: number;
  fx?: number;
  fy?: number;
}) {
  return (
    <radialGradient id={id} cx={cx} cy={cy} r={r} fx={fx ?? cx} fy={fy ?? cy}>
      {stops.map(([offset, color, opacity], i) => (
        <stop key={i} offset={offset} stopColor={color} stopOpacity={opacity ?? 1} />
      ))}
    </radialGradient>
  );
}

/** A soft contact shadow under an object. */
export function GroundShadow({
  cx = 60,
  cy = 104,
  rx = 34,
  ry = 6,
}: Partial<Record<'cx' | 'cy' | 'rx' | 'ry', number>>) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#1A2350" opacity={0.13} />;
}

/** The glossy highlight that makes a shape read as rounded plastic or glass. */
export function Gloss({ d, opacity = 0.55 }: { d: string; opacity?: number }) {
  return <path d={d} fill="#FFFFFF" opacity={opacity} />;
}

/** Deterministic pseudo-random numbers, so server and client draw the same scenery. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Motion settings for one part of live art (styles/live-art.css): `lv({ d: '3s', amp: '-2px' })`
 * becomes `--d: 3s; --amp: -2px`.
 */
export function lv(vars: Record<string, string | number>): React.CSSProperties {
  const style: Record<string, string> = {};
  for (const [key, value] of Object.entries(vars)) style[`--${key}`] = String(value);
  return style as React.CSSProperties;
}

/**
 * A point on a circle, rounded to hundredths: Node and browsers disagree in the
 * last digits of `Math.cos`, which would make server and client markup differ.
 */
export function polar(cx: number, cy: number, r: number, angle: number): [number, number] {
  return [
    Math.round((cx + Math.cos(angle) * r) * 100) / 100,
    Math.round((cy + Math.sin(angle) * r) * 100) / 100,
  ];
}

interface Paint {
  stops: string[];
  /** Down (the default), across, or towards the bottom right corner; `ball` is lit from the top left. */
  to?: 'side' | 'diag' | 'ball' | 'glow';
}
export const side = (...stops: string[]): Paint => ({ stops, to: 'side' });
export const diag = (...stops: string[]): Paint => ({ stops, to: 'diag' });
export const ball = (...stops: string[]): Paint => ({ stops, to: 'ball' });
/** One colour that fades out towards the edge: light around a lamp. */
export const glow = (color: string): Paint => ({ stops: [color], to: 'glow' });

/**
 * An illustration's gradients in one go: `usePaints({ hull: ['#f65', '#c32'], sun: ball('#fff', '#fb0') })`
 * gives the `<defs>` and a `url` for each name. A plain list runs from top to bottom.
 */
export function usePaints<const K extends string>(paints: Record<K, readonly string[] | Paint>) {
  const keys = Object.keys(paints) as K[];
  const { ids, url } = useGradientIds(keys);
  const defs = (
    <defs>
      {keys.map((key) => {
        const value = paints[key];
        const { stops, to }: Paint = Array.isArray(value) ? { stops: value } : (value as Paint);
        const spread = stops.map((color, i): Stop => [
          stops.length > 1 ? i / (stops.length - 1) : 0,
          color,
        ]);
        if (to === 'glow')
          return (
            <Radial
              key={key}
              id={ids[key]}
              stops={[
                [0, stops[0]!, 0.85],
                [1, stops[0]!, 0],
              ]}
            />
          );
        if (to === 'ball')
          return <Radial key={key} id={ids[key]} cx={0.36} cy={0.3} r={0.8} stops={spread} />;
        return (
          <Linear
            key={key}
            id={ids[key]}
            x2={to ? 1 : 0}
            y2={to === 'side' ? 0 : 1}
            stops={spread}
          />
        );
      })}
    </defs>
  );
  return { defs, url };
}

type Motion =
  | 'bob'
  | 'rock'
  | 'spin'
  | 'spin-back'
  | 'drift'
  | 'cross'
  | 'rise'
  | 'fall'
  | 'flap'
  | 'twinkle'
  | 'flicker'
  | 'pulse'
  | 'glow'
  | 'ripple'
  | 'blink'
  | 'billow'
  | 'hop'
  | 'shine'
  | 'appear'
  | 'wave'
  | 'flip'
  | 'dash'
  | 'glide'
  | 'nod'
  | 'peek';

/**
 * A part that moves (styles/live-art.css): `<Live move="bob" d="3s" amp="-3px">`.
 * What is inside keeps its own `transform`; the motion is the group's.
 */
export function Live({
  move,
  children,
  ...vars
}: {
  move: Motion;
  children: ReactNode;
  d?: string;
  delay?: string;
  amp?: string;
  o?: string;
  s?: number;
  lo?: number;
  turn?: string;
  x0?: string;
  y0?: string;
  x1?: string;
  y1?: string;
}) {
  return (
    <g className={`la la-${move}`} style={lv(vars as Record<string, string | number>)}>
      {children}
    </g>
  );
}

/** Eyes that blink, set `gap` apart; with no gap one eye, for an animal seen from the side. */
export function Eyes({ x, y, gap, r = 2.4 }: { x: number; y: number; gap: number; r?: number }) {
  return (
    <Live move="blink" d="4.6s">
      {(gap ? [x - gap / 2, x + gap / 2] : [x]).map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={y} r={r} fill="#1F2937" />
          <circle cx={cx + r * 0.3} cy={y - r * 0.35} r={r * 0.34} fill="#FFFFFF" />
        </g>
      ))}
    </Live>
  );
}
