import { describe, expect, it, vi } from 'vitest';
import type { TimelineActivity } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';
import { awayAt, eveningOf, placeTonight } from './tonight';

vi.mock('@/i18n/navigation', () => ({}));

const tz = 'Europe/Oslo';
const tromso = { lat: 69.65, lng: 18.96 };
const fjord = { lat: 69.52, lng: 20.41 };
const lodge = { lat: 69.38, lng: 20.27 };

const step = (id: string, day: string, at: string, over: Partial<TimelineActivity> = {}) =>
  ({
    day,
    joined: true,
    activity: { id, type: 'meal', status: 'published', startAt: `${day}T${at}:00.000Z`, ...over },
  }) as unknown as Point;
const placed = (geo: object) => ({ location: { name: 'There', geo } }) as Partial<TimelineActivity>;

describe('which night it is', () => {
  it('is still the evening before until four', () => {
    expect(eveningOf(new Date('2026-12-29T19:10:00Z'), tz)).toEqual({
      day: '2026-12-29',
      hour: 20,
    });
    expect(eveningOf(new Date('2026-12-30T00:30:00Z'), tz)).toEqual({
      day: '2026-12-29',
      hour: 25,
    });
    expect(eveningOf(new Date('2026-12-30T04:30:00Z'), tz)).toEqual({ day: '2026-12-30', hour: 5 });
  });
});

describe('where the member is that night', () => {
  const ride = step('ride', '2026-12-29', '14:00', {
    type: 'transport',
    config: {
      mode: 'bus',
      from: { name: 'Hotel', geo: tromso },
      to: { name: 'Lodge', geo: lodge },
    },
  } as Partial<TimelineActivity>);
  const days = [
    step('walk', '2026-12-28', '10:00', placed(fjord)),
    ride,
    step('later', '2026-12-30', '10:00', placed(tromso)),
  ];
  it('is where the last step ends, a ride where it arrives', () => {
    expect(placeTonight(days, tromso, '2026-12-28')).toEqual(fjord);
    expect(placeTonight(days, tromso, '2026-12-29')).toEqual(lodge);
  });
  it('is the destination when no step says more, or not for this member', () => {
    expect(placeTonight([], tromso, '2026-12-29')).toEqual(tromso);
    expect(placeTonight([{ ...ride, joined: false } as Point], tromso, '2026-12-29')).toEqual(
      tromso,
    );
    expect(placeTonight([], null, '2026-12-29')).toBeNull();
  });
  it('is away on every night but the last, unless a step is still on', () => {
    const from = '2026-12-31T20:00:00.000Z';
    expect(awayAt(days, '2026-12-30', '2026-12-31', from)).toBe(true);
    expect(awayAt(days, '2026-12-31', '2026-12-31', from)).toBe(false);
    const party = step('party', '2026-12-31', '19:00', { endAt: '2027-01-01T00:30:00.000Z' });
    expect(awayAt([party], '2026-12-31', '2026-12-31', from)).toBe(true);
  });
});
