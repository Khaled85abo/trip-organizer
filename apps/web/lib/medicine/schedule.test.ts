import { describe, expect, it } from 'vitest';
import type { TimelineActivity } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';
import {
  dosesOf,
  dueDoses,
  homeTimeThere,
  mealSteps,
  readBox,
  type Medicine,
  type MedicineTime,
} from './schedule';

const tokyo = {
  startDate: '2027-05-10T15:00:00Z', // 11 May there
  endDate: '2027-05-12T15:00:00Z', // 13 May there
  timeZone: 'Asia/Tokyo',
};
const item = (when: MedicineTime, id = 'm1'): Medicine => ({ id, name: 'Insulin', when });
const box = (...items: Medicine[]) => ({ home: 'Europe/Stockholm', items });
const iso = (d: { at: Date }) => d.at.toISOString();

const meal = (id: string, day: string, startAt: string, over: object = {}): Point =>
  ({
    day,
    joined: true,
    activity: {
      id,
      type: 'meal',
      startAt,
      allDay: false,
      status: 'planned',
      config: { mealKind: 'dinner' },
    } as unknown as TimelineActivity,
    ...over,
  }) as Point;

describe('medication that follows the clock', () => {
  it('keeps the rhythm of home, whatever day it is there', () => {
    // 20:00 in Stockholm is 03:00 the next day in Tokyo.
    const doses = dosesOf(box(item({ kind: 'home', time: '20:00' })), tokyo, []);
    expect(doses.map(iso)).toEqual([
      '2027-05-10T18:00:00.000Z',
      '2027-05-11T18:00:00.000Z',
      '2027-05-12T18:00:00.000Z',
    ]);
    expect(doses.map((d) => d.day)).toEqual(['2027-05-11', '2027-05-12', '2027-05-13']);
    expect(homeTimeThere('2027-05-11', '20:00', 'Europe/Stockholm', 'Asia/Tokyo')).toEqual({
      time: '03:00',
      dayShift: 1,
      hours: 7,
    });
    expect(homeTimeThere('2027-05-11', '02:00', 'Europe/Stockholm', 'America/New_York')).toEqual({
      time: '20:00',
      dayShift: -1,
      hours: -6,
    });
  });

  it('takes the time there from the trip’s clock', () => {
    const doses = dosesOf(box(item({ kind: 'there', time: '08:00' })), tokyo, []);
    expect(doses.map(iso)[0]).toBe('2027-05-10T23:00:00.000Z');
    expect(doses).toHaveLength(3);
  });

  it('moves with the meal, and has a time for days without it', () => {
    const medicine = item({ kind: 'meal', meal: 'dinner', time: '19:00' });
    const at = (points: Point[]) => dosesOf(box(medicine), tokyo, mealSteps(points));
    const planned = at([meal('d1', '2027-05-11', '2027-05-11T09:30:00Z')]);
    expect(planned.map(iso)).toEqual([
      '2027-05-11T09:30:00.000Z',
      '2027-05-12T10:00:00.000Z',
      '2027-05-13T10:00:00.000Z',
    ]);
    expect(planned[0]!.activityId).toBe('d1');
    const moved = at([meal('d1', '2027-05-11', '2027-05-11T11:00:00Z')]);
    expect(iso(moved[0]!)).toBe('2027-05-11T11:00:00.000Z');
    // The same dose, so a tick made before the move still counts.
    expect(moved[0]!.id).toBe(planned[0]!.id);
    // A dinner sat out is no dinner: the time chosen for such days counts.
    const out = at([meal('d1', '2027-05-11', '2027-05-11T11:00:00Z', { joined: false })]);
    expect(iso(out[0]!)).toBe('2027-05-11T10:00:00.000Z');
  });

  it('is due from 15 minutes before until answered, never twice at once', () => {
    const doses = dosesOf(box(item({ kind: 'there', time: '08:00' })), tokyo, []);
    const due = (now: string, done = {}) => dueDoses(doses, done, new Date(now)).map((d) => d.day);
    expect(due('2027-05-10T22:44:00Z')).toEqual([]);
    expect(due('2027-05-10T22:45:00Z')).toEqual(['2027-05-11']);
    expect(due('2027-05-11T10:00:00Z')).toEqual(['2027-05-11']);
    expect(due('2027-05-11T10:00:00Z', { 'm1:2027-05-11': 'taken' })).toEqual([]);
    // Yesterday's is no longer asked about once today's is due.
    expect(due('2027-05-11T22:50:00Z')).toEqual(['2027-05-12']);
    // Morning and evening of one medicine are two reminders, still shown one at a time.
    const twice = dosesOf(
      box(item({ kind: 'there', time: '08:00' }), {
        ...item({ kind: 'there', time: '20:00' }, 'm2'),
        name: 'insulin ',
      }),
      tokyo,
      [],
    );
    expect(dueDoses(twice, {}, new Date('2027-05-11T11:30:00Z')).map((d) => d.id)).toEqual([
      'm2:2027-05-11',
    ]);
    // Nor for ever after the trip.
    expect(due('2027-05-14T00:00:00Z')).toEqual([]);
  });

  it('says so when what the phone kept cannot be read', () => {
    expect(readBox(null, 'Europe/Stockholm')).toEqual({
      home: 'Europe/Stockholm',
      items: [],
      done: {},
    });
    const kept = { ...box(item({ kind: 'there', time: '08:00' })), done: { a: 'taken', b: 1 } };
    expect(readBox(JSON.stringify(kept), 'UTC')).toEqual({ ...kept, done: { a: 'taken' } });
    for (const raw of [
      '{',
      'null',
      '{"home":"Mars/Base","items":[]}',
      JSON.stringify({
        ...kept,
        items: [{ id: 'x', name: 'y', when: { kind: 'there', time: '8' } }],
      }),
    ])
      expect(readBox(raw, 'UTC')).toBeNull();
  });
});
