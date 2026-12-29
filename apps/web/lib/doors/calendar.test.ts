import { describe, expect, it } from 'vitest';
import { doorCounts } from '@trip-organizer/shared';
import type { Point } from '@/lib/trip/points';
import { doorDate, doorDays, doorGrid, fillDoor, readOpened } from './calendar';

const now = new Date('2027-06-10T08:00:00Z');
const point = (id: string, type = 'custom', over: object = {}) =>
  ({
    joined: true,
    open: [],
    activity: { id, type, status: 'planned' },
    ...over,
  }) as unknown as Point;
const bus = point('bus', 'transport');
const zoo = point('zoo');
const spa = point('spa', 'ticketed');
const fill = (door: number, points: Point[], over: object = {}) =>
  fillDoor({ door, daysLeft: 5, count: 7, points, firstDayTempC: null, now, ...over });

describe('the advent calendar', () => {
  it('has a piece of the picture for every door, departure day last', () => {
    for (const count of doorCounts) {
      const { columns, rows } = doorGrid[count];
      const spare = columns * rows - doorDays(count).length;
      expect(spare, String(count)).toBe(count === 10 ? 1 : 0);
    }
    expect(doorDays(7)).toEqual([7, 6, 5, 4, 3, 2, 1, 0]);
  });

  it('fills an empty door with what there is to look forward to', () => {
    const ids = [7, 6, 5].map((door) => {
      const f = fill(door, [bus, zoo, spa]);
      return f.kind === 'step' ? f.point.activity.id : f.kind;
    });
    expect(ids).toEqual(['zoo', 'spa', 'zoo']);
    expect(fill(6, [bus])).toMatchObject({ kind: 'step', point: bus });
    expect(fill(6, [])).toEqual({ kind: 'wait' });
    const off = point('off', 'custom', { joined: false });
    expect(fill(6, [off])).toEqual({ kind: 'wait' });
  });

  it('has the weather near the end, packing the day before and the first step on the day', () => {
    expect(fill(3, [zoo], { firstDayTempC: 18 })).toEqual({ kind: 'weather', tempC: 18 });
    expect(fill(3, [zoo])).toMatchObject({ kind: 'step' });
    expect(fill(1, [zoo])).toEqual({ kind: 'packing' });
    expect(fill(0, [bus, zoo])).toMatchObject({ kind: 'first', point: bus });
  });

  it('puts a choice that closes within two days behind today’s door only', () => {
    const asks = (deadline: string) => point('meal', 'meal', { open: [{ id: 'a1', deadline }] });
    const soon = asks('2027-06-11T20:00:00Z');
    expect(fill(5, [zoo, soon])).toMatchObject({ kind: 'ask', actionId: 'a1' });
    expect(fill(6, [zoo, soon])).toMatchObject({ kind: 'step' });
    expect(fill(5, [zoo, asks('2027-06-14T20:00:00Z')])).toMatchObject({ kind: 'step' });
    expect(fill(5, [zoo, asks('2027-06-09T20:00:00Z')])).toMatchObject({ kind: 'step' });
  });

  it('counts the dates in days, also across a clock change', () => {
    // The clocks go forward on 28 March 2027: a day of 23 hours.
    const start = '2027-03-29T22:00:00Z'; // 30 March, midnight in Stockholm
    expect(
      [0, 1, 2, 3].map((d) => doorDate(start, 'Europe/Stockholm', d).toISOString().slice(0, 10)),
    ).toEqual(['2027-03-30', '2027-03-29', '2027-03-28', '2027-03-27']);
  });

  it('reads the doors opened on this phone', () => {
    expect([...readOpened('[7,6,"x"]')]).toEqual([7, 6]);
    expect(readOpened('{').size).toBe(0);
    expect(readOpened(null).size).toBe(0);
  });
});
