import type { BookLine } from '@trip-organizer/shared';

/** About how many lines of print an answer takes in a narrow column. */
const height = (line: Pick<BookLine, 'text' | 'name'>) =>
  1.5 + Math.ceil(line.text.length / 38) + (line.name ? 1 : 0);

/**
 * A day's answers over the book's pages: all beside the photos if that leaves
 * the photos room enough (`most`), otherwise what fits there first, then whole
 * pages of them. Long days get more pages, never smaller print.
 */
export function pageLines<T extends Pick<BookLine, 'text' | 'name'>>(
  lines: T[],
  { first, most, rest }: { first: number; most: number; rest: number },
): T[][] {
  if (lines.reduce((sum, line) => sum + height(line), 0) <= most) return [lines];
  const pages: T[][] = [[]];
  let room = first;
  for (const line of lines) {
    const h = height(line);
    if (h > room && (pages.at(-1)!.length || pages.length === 1)) {
      pages.push([]);
      room = rest;
    }
    pages.at(-1)!.push(line);
    room -= h;
  }
  return pages;
}

/** How up to six photos share a page: columns, rows, and which one is large. */
export const collage: Record<number, { columns: number; rows: number; spans: string[] }> = {
  1: { columns: 1, rows: 1, spans: [''] },
  2: { columns: 1, rows: 2, spans: ['', ''] },
  3: { columns: 2, rows: 5, spans: ['col-span-2 row-span-3', 'row-span-2', 'row-span-2'] },
  4: { columns: 2, rows: 2, spans: ['', '', '', ''] },
  5: {
    columns: 6,
    rows: 2,
    spans: ['col-span-3', 'col-span-3', 'col-span-2', 'col-span-2', 'col-span-2'],
  },
  6: { columns: 2, rows: 3, spans: ['', '', '', '', '', ''] },
};
