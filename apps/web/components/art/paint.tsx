'use client';

import { useId } from 'react';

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
