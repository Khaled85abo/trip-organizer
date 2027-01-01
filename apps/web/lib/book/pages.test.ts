import { describe, expect, it } from 'vitest';
import { MAX_BOOK_PHOTOS } from '@trip-organizer/shared';
import { collage, pageLines } from './pages';

describe('answers over pages', () => {
  const short = { text: 'Waffles!', name: 'Ben' };
  const long = { text: 'x'.repeat(160), name: null };

  it('stay on one page while they fit', () => {
    const room = { first: 20, most: 40, rest: 60 };
    expect(pageLines([short, long], room)).toEqual([[short, long]]);
    expect(pageLines([], room)).toEqual([[]]);
    // A few more than planned make the photos smaller, not a page of their own.
    expect(
      pageLines(
        Array.from({ length: 6 }, () => long),
        room,
      ),
    ).toHaveLength(1);
  });

  it('go on to further pages, and none is lost', () => {
    const lines = Array.from({ length: 40 }, () => long);
    const pages = pageLines(lines, { first: 14, most: 30, rest: 44 });
    expect(pages.length).toBeGreaterThan(2);
    expect(pages.flat()).toHaveLength(40);
    expect(pages[0]!.length).toBeLessThan(pages[1]!.length);
  });

  it('move on whole where there is no room beside the photos', () => {
    expect(pageLines([long], { first: 2, most: 4, rest: 44 })).toEqual([[], [long]]);
  });
});

it('has a place for every number of photos', () => {
  for (let n = 1; n <= MAX_BOOK_PHOTOS; n++) expect(collage[n]!.spans).toHaveLength(n);
});
