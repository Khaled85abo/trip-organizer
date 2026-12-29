import { describe, expect, it } from 'vitest';
import type { BigScreenStep } from '@trip-organizer/shared';
import { daysUntil, nextPhoto, screenDay, SCREEN_ROWS } from './day';

const step = (id: string, startAt: string, endAt: string | null = null): BigScreenStep => ({
  id,
  title: { default: id },
  art: 'pin',
  startAt,
  endAt,
  allDay: false,
  place: null,
  delayMinutes: null,
});
const tz = 'Europe/Stockholm';
const days = [
  {
    date: '2027-06-11',
    steps: [
      step('breakfast', '2027-06-11T06:00:00Z', '2027-06-11T07:00:00Z'),
      step('boat', '2027-06-11T08:00:00Z', '2027-06-11T09:30:00Z'),
      step('lunch', '2027-06-11T10:30:00Z'),
    ],
  },
  { date: '2027-06-12', steps: [step('workshop', '2027-06-12T07:30:00Z')] },
];

describe('a day on a big screen', () => {
  it('shows what happens now and what comes', () => {
    const d = screenDay(days, new Date('2027-06-11T08:30:00Z'), tz)!;
    expect([d.now?.id, d.next?.id, d.isToday]).toEqual(['boat', 'lunch', true]);
    expect(d.rows.map((r) => r.phase)).toEqual(['past', 'now', 'coming']);
    const between = screenDay(days, new Date('2027-06-11T09:45:00Z'), tz)!;
    expect([between.now, between.next?.id]).toEqual([null, 'lunch']);
  });

  it('turns to the next day once today is over, also without a new answer', () => {
    const evening = screenDay(days, new Date('2027-06-11T19:00:00Z'), tz)!;
    expect([evening.date, evening.isToday, evening.next?.id]).toEqual([
      '2027-06-12',
      false,
      'workshop',
    ]);
    const morning = screenDay(days, new Date('2027-06-12T05:00:00Z'), tz)!;
    expect(morning.isToday).toBe(true);
    // The last day stays up when everything is over; after it there is nothing.
    expect(screenDay(days, new Date('2027-06-12T18:00:00Z'), tz)?.rows[0]?.phase).toBe('past');
    expect(screenDay(days, new Date('2027-06-13T18:00:00Z'), tz)).toBeNull();
  });

  it('keeps what matters in view on a full day', () => {
    const many = Array.from({ length: 10 }, (_, i) =>
      step(`s${i}`, `2027-06-11T${String(6 + i).padStart(2, '0')}:00:00Z`),
    );
    const rows = screenDay(
      [{ date: '2027-06-11', steps: many }],
      new Date('2027-06-11T09:30:00Z'),
      tz,
    )!.rows;
    expect(rows).toHaveLength(SCREEN_ROWS);
    expect(rows.map((r) => r.step.id).slice(0, 2)).toEqual(['s2', 's3']);
  });

  it('counts the days until the trip by its own calendar', () => {
    const start = '2027-06-10T22:00:00.000Z'; // midnight in Stockholm
    expect(daysUntil(start, new Date('2027-06-08T21:00:00Z'), tz)).toBe(3);
    expect(daysUntil(start, new Date('2027-06-08T23:00:00Z'), tz)).toBe(2);
    expect(daysUntil(start, new Date('2027-06-12T10:00:00Z'), tz)).toBe(0);
  });
});

describe('the slideshow', () => {
  const photos = [{ id: 'c' }, { id: 'b' }, { id: 'a' }];
  it('shows each once, a new one next, then starts again', () => {
    expect(nextPhoto(photos, new Set(['c']), 'c')).toEqual({
      photo: { id: 'b' },
      newRound: false,
    });
    expect(nextPhoto([{ id: 'd' }, ...photos], new Set(['c', 'b']), 'b').photo?.id).toBe('d');
    expect(nextPhoto(photos, new Set(['a', 'b', 'c']), 'c')).toEqual({
      photo: { id: 'b' },
      newRound: true,
    });
    expect(nextPhoto([{ id: 'a' }], new Set(['a']), 'a').photo?.id).toBe('a');
    expect(nextPhoto([], new Set(), null).photo).toBeNull();
  });
});
