import { describe, expect, it } from 'vitest';
import { screensToKeep, TRIP_SCREENS } from './screens';

const NOW = new Date('2026-12-25T10:00:00Z');

const trip = (id: string, start: string, end: string, timeZone = 'Europe/Stockholm') => ({
  id,
  startDate: `${start}T00:00:00.000+01:00`,
  endDate: `${end}T00:00:00.000+01:00`,
  timeZone,
  status: 'live',
});

describe('screensToKeep', () => {
  it('lists each trip in its window with its screens, and none outside', () => {
    const message = screensToKeep(
      'sv',
      [trip('now', '2026-12-24', '2026-12-30'), trip('spring', '2027-04-01', '2027-04-05')],
      new Map(),
      NOW,
    );
    expect(message.type).toBe('keep-screens');
    expect(message.locale).toBe('sv');
    expect(message.trips.map((t) => t.id)).toEqual(['now']);
    expect(message.trips[0]!.screens).toEqual([...TRIP_SCREENS]);
  });

  it('gives the trip’s days as instants in its own time zone, and when its window closes', () => {
    const [kept] = screensToKeep(
      'en',
      [trip('now', '2026-12-24', '2026-12-30')],
      new Map(),
      NOW,
    ).trips;
    // Stockholm is UTC+1 in winter: local midnight is 23:00 the day before.
    expect(kept!.start).toBe('2026-12-23T23:00:00.000Z');
    expect(kept!.end).toBe('2026-12-30T23:00:00.000Z');
    // One day after the last: the window closes at the end of 31 December.
    expect(kept!.until).toBe('2026-12-31T23:00:00.000Z');
  });

  it('adds the pages of the steps near in time: 48 h before to 24 h after, like their tickets', () => {
    const steps = [
      { id: 'tonight', startAt: '2026-12-25T18:00:00Z', endAt: '2026-12-25T21:00:00Z' },
      { id: 'saturday', startAt: '2026-12-27T08:00:00Z', endAt: null },
      { id: 'monday', startAt: '2026-12-28T09:00:00Z', endAt: null },
      { id: 'yesterday', startAt: '2026-12-24T07:00:00Z', endAt: '2026-12-24T09:00:00Z' },
      { id: 'tuesday', startAt: '2026-12-22T07:00:00Z', endAt: '2026-12-22T09:00:00Z' },
    ];
    const [kept] = screensToKeep(
      'en',
      [trip('now', '2026-12-20', '2026-12-30')],
      new Map([['now', steps]]),
      NOW,
    ).trips;
    expect(kept!.screens.filter((s) => s.startsWith('/activity/'))).toEqual([
      '/activity/tonight',
      '/activity/saturday',
    ]);
  });

  it('says so when no trip is in its window, so the worker drops what it held', () => {
    expect(
      screensToKeep('en', [trip('spring', '2027-04-01', '2027-04-05')], new Map(), NOW),
    ).toEqual({ type: 'keep-screens', locale: 'en', trips: [] });
  });
});
