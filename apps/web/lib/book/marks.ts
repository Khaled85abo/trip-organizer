/** Where a stop is on a picture of a map, in percent of its width and height. */
export interface MapMark {
  /** The stop's number in the day, or several where stops share a place. */
  label: string;
  x: number;
  y: number;
}

/** `1, 2, 3, 5` as `1–3 · 5`. */
export function numbers(ns: number[]): string {
  const runs: [number, number][] = [];
  for (const n of [...new Set(ns)].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && n === last[1] + 1) last[1] = n;
    else runs.push([n, n]);
  }
  return runs.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(' · ');
}

/**
 * Stops that would lie on each other become one mark with all their numbers
 * (*1 · 4*): breakfast and the night are often at the same hotel.
 */
export function mergeMarks(
  stops: { n: number; x: number; y: number }[],
  size: { width: number; height: number },
  /** Pixels between two marks that can still be told apart. */
  apart = 22,
): MapMark[] {
  const groups: { ns: number[]; x: number; y: number }[] = [];
  for (const s of stops) {
    const near = groups.find((g) => Math.hypot(g.x - s.x, g.y - s.y) < apart);
    if (near) near.ns.push(s.n);
    else groups.push({ ns: [s.n], x: s.x, y: s.y });
  }
  return groups.map((g) => ({
    label: numbers(g.ns),
    x: (g.x / size.width) * 100,
    y: (g.y / size.height) * 100,
  }));
}
