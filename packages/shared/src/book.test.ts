import { describe, expect, it } from 'vitest';
import { bookDays, bookOpensAt, lineDayNow, pickForBook, questionOf } from './book';

const trip = {
  startDate: new Date('2027-06-17T22:00:00Z'),
  endDate: new Date('2027-06-19T22:00:00Z'),
  timeZone: 'Europe/Stockholm',
};

describe('when', () => {
  it('opens at six on the last evening, where the trip is', () => {
    expect(bookDays(trip)).toEqual(['2027-06-18', '2027-06-19', '2027-06-20']);
    expect(bookOpensAt(trip).toISOString()).toBe('2027-06-20T16:00:00.000Z');
  });

  it('asks about today, in the evening of a trip day only', () => {
    expect(lineDayNow(trip, new Date('2027-06-18T15:59:00Z'))).toBeNull();
    expect(lineDayNow(trip, new Date('2027-06-18T16:00:00Z'))).toBe('2027-06-18');
    expect(lineDayNow(trip, new Date('2027-06-18T21:59:00Z'))).toBe('2027-06-18');
    expect(lineDayNow(trip, new Date('2027-06-17T17:00:00Z'))).toBeNull();
    expect(lineDayNow(trip, new Date('2027-06-21T17:00:00Z'))).toBeNull();
  });

  it('asks something else each day, and starts over', () => {
    expect([0, 1, 5].map(questionOf)).toEqual(['best', 'laugh', 'best']);
  });
});

describe('which photos', () => {
  const photo = (n: number, hearts = 0) => ({
    id: `p${n}`,
    takenAt: `2027-06-18T${String(n).padStart(2, '0')}:00:00Z`,
    hearts,
  });
  const ids = (list: { id: string }[]) => list.map((p) => p.id);

  it('takes those with the most hearts and shows them in the order of the day', () => {
    const photos = [photo(8, 1), photo(9, 5), photo(10, 2), photo(11, 4)];
    expect(ids(pickForBook(photos, 3))).toEqual(['p9', 'p10', 'p11']);
  });

  it('fills up from across the day, not only from the morning', () => {
    const photos = [photo(20, 3), ...[6, 7, 8, 9, 10, 11, 12, 13].map((n) => photo(n))];
    expect(ids(pickForBook(photos, 3))).toEqual(['p8', 'p12', 'p20']);
  });

  it('shows a day with few photos whole', () => {
    expect(ids(pickForBook([photo(9), photo(8)]))).toEqual(['p8', 'p9']);
    expect(pickForBook([])).toEqual([]);
  });
});
