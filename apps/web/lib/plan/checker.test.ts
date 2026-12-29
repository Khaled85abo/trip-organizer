import { describe, expect, it } from 'vitest';
import { countries } from '@trip-organizer/shared';
import type { TimelineActivity } from '@/lib/parse/timeline';
import { checkPlan, islamicMonth, swedishEve, walkMinutes, type CheckInput } from './checker';

const act = (
  id: string,
  startAt: string,
  over: Partial<TimelineActivity> = {},
): TimelineActivity => ({
  id,
  type: 'custom',
  title: { default: id },
  description: null,
  startAt,
  endAt: null,
  allDay: false,
  location: null,
  participation: 'everyone',
  capacity: null,
  choiceDeadline: null,
  config: {},
  art: null,
  facilities: null,
  status: 'planned',
  liveStatus: null,
  updatedAt: '2027-06-01T00:00:00.000Z',
  ...over,
});

const base: CheckInput = {
  activities: [],
  timeZone: 'Europe/Stockholm',
  destinationGeo: null,
  country: countries.SE!,
  countryCode: 'SE',
  holidays: [],
  needs: null,
  actions: [],
  dismissed: [],
  now: new Date('2027-06-15T08:00:00Z'),
};
const kinds = (input: Partial<CheckInput>) => checkPlan({ ...base, ...input }).map((f) => f.kind);

describe('plan checker', () => {
  it('finds overlaps and transfers too short to walk', () => {
    const square = { name: 'Square', geo: { lat: 59.3293, lng: 18.0686 } };
    const museum = { name: 'Museum', geo: { lat: 59.3486, lng: 18.0686 } }; // about 2.1 km north
    const findings = checkPlan({
      ...base,
      activities: [
        act('a', '2027-06-18T07:00:00Z', { endAt: '2027-06-18T08:00:00Z', location: square }),
        act('b', '2027-06-18T08:10:00Z', { endAt: '2027-06-18T09:00:00Z', location: museum }),
        act('c', '2027-06-18T08:30:00Z', { endAt: '2027-06-18T09:30:00Z' }),
      ],
    });
    expect(findings.map((f) => [f.kind, f.activityId])).toEqual([
      ['tightTransfer', 'b'],
      ['overlap', 'c'],
    ]);
    expect(findings[0]!.values).toEqual({ need: walkMinutes(2146), gap: 10 });
    // A town 25 km away is a ride, not a walk: no transfer finding.
    const town = { name: 'Saidnaya', geo: { lat: 59.55, lng: 18.0686 } };
    expect(
      checkPlan({
        ...base,
        activities: [
          act('a', '2027-06-18T07:00:00Z', { endAt: '2027-06-18T08:00:00Z', location: square }),
          act('b', '2027-06-18T08:10:00Z', { location: town }),
        ],
      }),
    ).toEqual([]);
  });

  it('warns about the dark, holidays and Sweden’s eves, once per day', () => {
    const trail = { name: 'Trail', geo: { lat: 59.3, lng: 18 } };
    const found = kinds({
      activities: [
        act('hike', '2027-06-18T18:00:00Z', {
          art: 'hiking',
          endAt: '2027-06-18T21:00:00Z',
          location: trail,
        }),
        act('fika', '2027-06-25T10:00:00Z'),
        act('lunch', '2027-06-25T11:00:00Z'),
        act('museum', '2027-06-19T10:00:00Z'),
      ],
      holidays: [{ date: '2027-06-19', localName: 'Testdagen', name: 'Test Day' }],
    });
    expect(found).toEqual(['afterSunset', 'holiday', 'eve']);
    expect(swedishEve('2027-06-25')).toBe('midsummer');
    expect(swedishEve('2027-06-18')).toBeNull();
  });

  it('knows Ramadan and Friday prayer where they shape the day', () => {
    // 1 March 2025 was the first day of Ramadan 1446.
    expect(islamicMonth(new Date('2025-03-05T10:00:00Z'), 'Asia/Damascus')).toBe(9);
    const found = kinds({
      timeZone: 'Asia/Damascus',
      country: countries.SY!,
      countryCode: 'SY',
      destinationGeo: { lat: 33.51, lng: 36.29 },
      activities: [
        act('lunch', '2025-03-05T10:00:00Z', { type: 'meal' }),
        act('iftar', '2025-03-05T16:00:00Z', { type: 'meal' }),
        act('mosque', '2025-03-07T09:00:00Z', { endAt: '2025-03-07T10:30:00Z' }),
      ],
    });
    expect(found).toEqual(['ramadan', 'friday']);
  });

  it('counts members with needs, never names, and choices still missing', () => {
    const found = kinds({
      needs: { wheelchair: 1, reducedMobility: 2 },
      activities: [
        act('walk', '2027-06-18T07:00:00Z', {
          facilities: {
            items: [{ kind: 'stepFree', status: 'no' }],
            terrain: 'stairs',
            walkMeters: 4200,
          },
        }),
      ],
      actions: [
        {
          id: 'x',
          activityId: 'walk',
          kind: 'choose',
          deadline: '2027-06-16T10:00:00Z',
          closedAt: null,
          audience: 9,
          done: 5,
        },
        {
          id: 'y',
          activityId: 'walk',
          kind: 'choose',
          deadline: '2027-06-30T10:00:00Z',
          closedAt: null,
          audience: 9,
          done: 5,
        },
      ],
    });
    expect(found).toEqual(['longWalk', 'stairs', 'noStepFree', 'choicesMissing']);
  });

  it('leaves out what organizers said is fine, until the step changes', () => {
    const lunch = act('lunch', '2027-06-25T11:00:00Z');
    const [eve] = checkPlan({ ...base, activities: [lunch] });
    expect(checkPlan({ ...base, activities: [lunch], dismissed: [eve!.key] })).toEqual([]);
  });

  it('keeps "choices missing" dismissed as members choose, back when the deadline moves', () => {
    const action = {
      id: 'x',
      activityId: 'walk',
      kind: 'choose',
      deadline: '2027-06-16T10:00:00Z',
      closedAt: null,
      audience: 9,
      done: 5,
    };
    const [first] = checkPlan({ ...base, actions: [action] });
    expect(
      checkPlan({ ...base, actions: [{ ...action, done: 7 }], dismissed: [first!.key] }),
    ).toEqual([]);
    expect(
      checkPlan({
        ...base,
        actions: [{ ...action, deadline: '2027-06-17T10:00:00Z' }],
        dismissed: [first!.key],
      }),
    ).toHaveLength(1);
  });
});
