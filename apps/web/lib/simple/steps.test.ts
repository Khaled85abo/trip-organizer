import { describe, expect, it } from 'vitest';
import type { Point } from '@/lib/trip/points';
import { simpleSteps, startFor } from './steps';

const square = { lat: 59.3275, lng: 18.0675 };
const museum = { lat: 59.328, lng: 18.0914 }; // about 1,350 m away
const faraway = { lat: 59.65, lng: 17.93 };

const step = (id: string, startAt: string, endAt: string, over: object = {}, joined = true) =>
  ({
    joined,
    choice: null,
    activity: {
      id,
      type: 'custom',
      startAt,
      endAt,
      allDay: false,
      status: 'planned',
      location: null,
      config: {},
      ...over,
    },
  }) as unknown as Point;
const at = (geo: object) => ({ location: { name: 'x', geo } });
const simple = (points: Point[], now: string) =>
  simpleSteps(points, 'Europe/Stockholm', new Date(now));

const hotel = step('hotel', '2027-06-01T13:00:00Z', '2027-06-04T09:00:00Z');
const lunch = step('lunch', '2027-06-02T10:00:00Z', '2027-06-02T11:00:00Z', at(square));
const visit = step('visit', '2027-06-02T12:00:00Z', '2027-06-02T14:00:00Z', at(museum));

describe('the simple view', () => {
  it('says the step that started last, and the one after it', () => {
    const { now, next } = simple([hotel, lunch, visit], '2027-06-02T10:30:00Z');
    expect(now?.point.activity.id).toBe('lunch');
    expect(next?.point.activity.id).toBe('visit');
    expect(simple([hotel], '2027-06-02T10:30:00Z').next).toBeNull();
    expect(simple([], '2027-06-02T10:30:00Z')).toEqual({ now: null, next: null });
  });

  it('passes over what is cancelled or what the member sits out', () => {
    const off = step('off', '2027-06-02T11:30:00Z', '2027-06-02T11:45:00Z', {
      status: 'cancelled',
    });
    const out = step('out', '2027-06-02T11:30:00Z', '2027-06-02T11:45:00Z', {}, false);
    expect(simple([lunch, off, out, visit], '2027-06-02T11:10:00Z').next?.point.activity.id).toBe(
      'visit',
    );
  });

  it('says when to leave only when both places are known and within a walk', () => {
    const leave = simple([lunch, visit], '2027-06-02T10:30:00Z').next!.leave!;
    expect(leave.minutes).toBeGreaterThan(20);
    expect(leave.minutes).toBeLessThan(35);
    expect(leave.at.getTime()).toBeLessThanOrEqual(
      Date.parse('2027-06-02T12:00:00Z') - leave.minutes * 60_000,
    );
    expect(leave.at.getUTCMinutes() % 5).toBe(0);
    const far = step('far', '2027-06-02T12:00:00Z', '2027-06-02T14:00:00Z', at(faraway));
    expect(simple([lunch, far], '2027-06-02T10:30:00Z').next!.leave).toBeNull();
    expect(simple([hotel, visit], '2027-06-02T10:30:00Z').next!.leave).toBeNull();
    // Yesterday's last place says nothing about where the member wakes up.
    expect(simple([lunch, visit], '2027-06-01T10:30:00Z').next!.leave).toBeNull();
  });

  it('goes by the slot the member booked', () => {
    const slots = [
      { id: 's1', startAt: '2027-06-02T12:00:00Z', capacity: 5 },
      { id: 's2', startAt: '2027-06-02T13:00:00Z', capacity: 5 },
    ];
    const spa = {
      ...step('spa', '2027-06-02T12:00:00Z', '2027-06-02T15:00:00Z', {
        type: 'ticketed',
        config: { slots },
      }),
      choice: { value: { slotId: 's2' } },
    } as unknown as Point;
    expect(startFor(spa).toISOString()).toBe('2027-06-02T13:00:00.000Z');
    expect(simple([spa], '2027-06-02T12:30:00Z')).toMatchObject({
      now: null,
      next: { start: new Date('2027-06-02T13:00:00Z') },
    });
  });
});
