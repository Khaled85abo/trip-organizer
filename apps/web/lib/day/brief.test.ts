import { describe, expect, it } from 'vitest';
import type { TimelineAction, TimelineActivity } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';
import { alarmFor, asksOfDay, briefMoment, buildBrief, dayWeather, sunsetWorry } from './brief';

const tz = 'Europe/Stockholm'; // UTC+2 in June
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
  updatedAt: startAt,
  ...over,
});
const point = (activity: TimelineActivity, open: Partial<TimelineAction>[] = []): Point =>
  ({
    activity,
    day: new Date(Date.parse(activity.startAt) + 2 * 3600_000).toISOString().slice(0, 10),
    phase: 'future',
    actions: [],
    open: open as TimelineAction[],
    responses: new Map(),
    choice: null,
    pod: null,
    joined: true,
    skipped: false,
    changed: false,
    badge: null,
  }) as Point;

// Day 1: 09:00 bus, 12:00 lunch, 15:00 hike until 23:00 (after the 22:08 sunset). Day 2: 08:00 ferry.
const bus = point(act('bus', '2027-06-18T07:00:00Z'));
const lunch = point(act('lunch', '2027-06-18T10:00:00Z'), [
  { id: 'a1', kind: 'choose', deadline: '2027-06-18T08:00:00Z' },
]);
const hike = point(
  act('hike', '2027-06-18T13:00:00Z', {
    art: 'hiking',
    endAt: '2027-06-18T21:00:00Z',
    location: { name: 'Trail', geo: { lat: 59.3, lng: 18 } },
  }),
);
const ferry = point(act('ferry', '2027-06-19T06:00:00Z', { art: 'ferry' }));
const points = [bus, lunch, hike, ferry];

describe('briefMoment', () => {
  it('is the morning card before the first step, the evening card for tomorrow at night', () => {
    expect(briefMoment(points, tz, new Date('2027-06-18T04:30:00Z'))).toEqual({
      kind: 'morning',
      day: '2027-06-18',
    });
    expect(briefMoment(points, tz, new Date('2027-06-18T08:00:00Z'))).toBeNull();
    expect(briefMoment(points, tz, new Date('2027-06-18T17:00:00Z'))).toEqual({
      kind: 'evening',
      day: '2027-06-19',
    });
    // After midnight the evening card is still about the day that is coming.
    expect(briefMoment(points, tz, new Date('2027-06-18T23:30:00Z'))).toEqual({
      kind: 'evening',
      day: '2027-06-19',
    });
    // No steps the next day: nothing in the evening.
    expect(briefMoment(points, tz, new Date('2027-06-19T18:00:00Z'))).toBeNull();
  });
});

describe('the card’s parts', () => {
  it('suggests an alarm half an hour before, rounded down', () => {
    expect(alarmFor([act('x', '2027-06-19T06:07:00Z')])?.toISOString()).toBe(
      '2027-06-19T05:35:00.000Z',
    );
    expect(alarmFor([act('x', '2027-06-19T00:00:00Z', { allDay: true })])).toBeNull();
  });

  it('says what to wear from the steps’ weather', () => {
    const w = dayWeather([bus.activity, hike.activity], (a) =>
      a.id === 'bus'
        ? { tempC: 4, condition: 'clear', isDay: true }
        : { tempC: 14, condition: 'rain', isDay: true },
    );
    expect(w).toMatchObject({ advice: 'layers', wet: true, min: { tempC: 4, activityId: 'bus' } });
    expect(dayWeather([bus.activity], () => null)).toBeNull();
  });

  it('lists what the day asks and warns about the sunset', () => {
    expect(asksOfDay(points, '2027-06-18', tz).map((a) => a.action.id)).toEqual(['a1']);
    expect(sunsetWorry([hike.activity], '2027-06-18', null)?.activityId).toBe('hike');
    expect(sunsetWorry([bus.activity], '2027-06-18', null)).toBeNull();
  });

  it('builds the evening card with what to have ready tomorrow', () => {
    const brief = buildBrief(
      { trip: { timeZone: tz, destinationGeo: null } as never },
      points,
      new Date('2027-06-18T17:00:00Z'),
      () => null,
      [{ id: 'swimsuit', key: 'swimsuit', group: 'steps', reasons: [], days: ['2027-06-19'] }],
    )!;
    expect(brief.kind).toBe('evening');
    expect(brief.steps.map((s) => s.id)).toEqual(['ferry']);
    expect(brief.alarm?.toISOString()).toBe('2027-06-19T05:30:00.000Z');
    expect(brief.ready.map((i) => i.key)).toEqual(['swimsuit']);
  });
});
