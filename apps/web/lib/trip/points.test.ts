import { describe, expect, it } from 'vitest';
import { defaultTripSettings } from '@trip-organizer/shared';
import type { Timeline, TimelineAction, TimelineActivity } from '@/lib/parse/timeline';
import { buildPoints, countedActions, initialFocus, tripLevelOpen } from './points';

const activity = (
  id: string,
  startAt: string,
  extra: Partial<TimelineActivity> = {},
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
  ...extra,
});

const action = (id: string, extra: Partial<TimelineAction>): TimelineAction => ({
  id,
  kind: 'acknowledge',
  required: true,
  audience: 'everyone',
  title: null,
  body: null,
  config: {},
  fallback: { type: 'keep_open' },
  source: 'module',
  ...extra,
});

function timeline(overrides: Partial<Timeline>): Timeline {
  return {
    trip: {
      id: 'trip',
      title: { default: 'Trip' },
      description: null,
      startDate: '2027-06-17T22:00:00.000Z',
      endDate: '2027-06-19T22:00:00.000Z',
      timeZone: 'Europe/Stockholm',
      themeId: 'archipelago',
      mode: 'auto',
      accent: null,
      cover: null,
      emoji: null,
      status: 'planning',
      destination: null,
      destinationGeo: null,
      settings: defaultTripSettings,
      sceneSetId: null,
    },
    me: {
      memberId: 'me',
      userId: 'u',
      role: 'member',
      isOrganizer: false,
      rsvp: 'yes',
      displayName: 'Me',
      guestNumber: 2,
      lastSeenAt: null,
    },
    roster: [],
    activities: [],
    actions: [],
    responses: [],
    choices: [],
    pods: [],
    changes: [],
    consent: null,
    profile: null,
    ...overrides,
  };
}

describe('Journey points', () => {
  const now = new Date('2027-06-18T10:00:00.000Z');
  const data = timeline({
    activities: [
      activity('lunch', '2027-06-18T10:30:00.000Z', { type: 'meal' }),
      activity('bus', '2027-06-18T07:00:00.000Z', { endAt: '2027-06-18T08:00:00.000Z' }),
      activity('briefing', '2027-06-18T09:30:00.000Z', { endAt: '2027-06-18T10:30:00.000Z' }),
      activity('boat', '2027-06-18T14:00:00.000Z', { participation: 'opt_in' }),
      activity('dinner', '2027-06-18T17:00:00.000Z', { status: 'cancelled' }),
    ],
    actions: [
      action('ack', { activityId: 'briefing' }),
      action('menu', {
        activityId: 'lunch',
        kind: 'choose',
        moduleKey: 'menu',
        deadline: '2027-06-18T12:00:00.000Z',
      }),
      action('rsvp', { activityId: 'boat', kind: 'rsvp', moduleKey: 'rsvp' }),
      action('boatMenu', { activityId: 'boat', kind: 'choose', audience: 'participants' }),
      action('dinnerAck', { activityId: 'dinner' }),
      action('shirt', { kind: 'answer', source: 'organizer' }),
    ],
    responses: [
      { id: 'r1', actionId: 'ack', status: 'done', value: {}, at: '2027-06-17T10:00:00.000Z' },
    ],
    changes: [
      {
        id: 'c1',
        activityId: 'lunch',
        kind: 'updated',
        fields: ['startAt'],
        actorName: null,
        at: '2027-06-17T12:00:00.000Z',
      },
    ],
  });
  const points = buildPoints(data, now);
  const byId = Object.fromEntries(points.map((p) => [p.activity.id, p]));

  it('orders points in time and places them past, now, next and future', () => {
    expect(points.map((p) => p.activity.id)).toEqual([
      'bus',
      'briefing',
      'lunch',
      'boat',
      'dinner',
    ]);
    expect(points.map((p) => p.phase)).toEqual(['past', 'now', 'next', 'future', 'future']);
    expect(byId.lunch!.day).toBe('2027-06-18');
  });

  it('opens on the point that is happening now', () => {
    expect(points[initialFocus(points)]!.activity.id).toBe('briefing');
    expect(points[initialFocus(points, '2027-06-18')]!.activity.id).toBe('briefing');
  });

  describe('on a later day of the trip', () => {
    // Day 2, 11:45 in Stockholm: the day-1 meeting is long over, lunch is next.
    const day2 = new Date('2027-06-19T09:45:00.000Z');
    const trip = (extra: TimelineActivity[] = []) =>
      buildPoints(
        timeline({
          activities: [
            activity('meeting', '2027-06-18T07:00:00.000Z', {
              type: 'gathering',
              endAt: '2027-06-18T07:30:00.000Z',
            }),
            activity('workshop', '2027-06-19T07:00:00.000Z', {
              endAt: '2027-06-19T09:00:00.000Z',
            }),
            activity('lunch', '2027-06-19T10:00:00.000Z', { type: 'meal' }),
            activity('dinner', '2027-06-19T17:00:00.000Z'),
            ...extra,
          ],
        }),
        day2,
      );

    it('opens on the step that comes next today, not on day one', () => {
      const p = trip();
      expect(p[initialFocus(p, '2027-06-19')]!.activity.id).toBe('lunch');
    });

    it('prefers today over something long that began on an earlier day', () => {
      const p = trip([
        activity('conference', '2027-06-18T06:00:00.000Z', { endAt: '2027-06-20T15:00:00.000Z' }),
      ]);
      expect(p[initialFocus(p, '2027-06-19')]!.activity.id).toBe('lunch');
    });

    it('opens on what runs now, the latest to start', () => {
      const p = trip([
        activity('conference', '2027-06-18T06:00:00.000Z', { endAt: '2027-06-20T15:00:00.000Z' }),
        activity('coffee', '2027-06-19T09:30:00.000Z', { endAt: '2027-06-19T10:15:00.000Z' }),
      ]);
      expect(p[initialFocus(p, '2027-06-19')]!.activity.id).toBe('coffee');
    });

    it('passes over a cancelled step', () => {
      const p = buildPoints(
        timeline({
          activities: [
            activity('lunch', '2027-06-19T10:00:00.000Z', { status: 'cancelled' }),
            activity('dinner', '2027-06-19T17:00:00.000Z'),
          ],
        }),
        day2,
      );
      expect(p[initialFocus(p, '2027-06-19')]!.activity.id).toBe('dinner');
    });
  });

  it('badges answered, open, urgent and cancelled points', () => {
    expect(byId.briefing!.badge).toBe('done');
    expect(byId.lunch!.badge).toBe('deadline');
    expect(byId.boat!.badge).toBe('action');
    expect(byId.dinner!.badge).toBe('cancelled');
    expect(byId.dinner!.open).toEqual([]);
  });

  it('asks only the RSVP until the member joins an opt-in activity', () => {
    expect(byId.boat!.joined).toBe(false);
    expect(byId.boat!.actions.map((a) => a.id)).toEqual(['rsvp']);
    const joined = buildPoints(
      {
        ...data,
        responses: [
          ...data.responses,
          { id: 'r2', actionId: 'rsvp', status: 'done', value: { answer: 'yes' }, at: '' },
        ],
      },
      now,
    ).find((p) => p.activity.id === 'boat')!;
    expect(joined.joined).toBe(true);
    expect(joined.open.map((a) => a.id)).toEqual(['boatMenu']);
  });

  it('marks points that changed since the member last looked', () => {
    expect(byId.lunch!.changed).toBe(true);
    expect(byId.bus!.changed).toBe(false);
  });

  it('lists trip-wide open actions separately', () => {
    expect(tripLevelOpen(data).map((a) => a.id)).toEqual(['shirt']);
  });
});

describe('a step sat out (docs/plans/quiet-helpers.md, section 2)', () => {
  const now = new Date('2027-06-18T06:00:00.000Z');
  const data = timeline({
    activities: [
      activity('lunch', '2027-06-18T10:30:00.000Z', { type: 'meal' }),
      activity('boat', '2027-06-18T14:00:00.000Z', { participation: 'opt_in' }),
    ],
    actions: [
      action('menu', { activityId: 'lunch', kind: 'choose', moduleKey: 'menu' }),
      action('rsvp', { activityId: 'boat', kind: 'rsvp', moduleKey: 'rsvp' }),
    ],
    responses: [
      {
        id: 'r',
        actionId: 'rsvp',
        status: 'done',
        value: { answer: 'yes' },
        at: '2027-06-17T10:00:00.000Z',
      },
    ],
  });

  it('stays in the plan, asks nothing, and is not taken part in, a yes included', () => {
    const [lunch, boat] = buildPoints({ ...data, skips: ['lunch', 'boat'] }, now);
    expect(lunch).toMatchObject({
      skipped: true,
      joined: false,
      badge: null,
      open: [],
      actions: [],
    });
    expect(boat).toMatchObject({ skipped: true, joined: false });
  });

  it('is as before once the member is back, also with a copy from before skips existed', () => {
    for (const skips of [[], undefined]) {
      const [lunch, boat] = buildPoints({ ...data, skips }, now);
      expect(lunch).toMatchObject({ skipped: false, joined: true });
      expect(lunch!.open.map((a) => a.id)).toEqual(['menu']);
      expect(boat!.joined).toBe(true);
    }
  });
});

describe('a change to confirm (docs/plans/close-at-hand.md, section 2)', () => {
  const now = new Date('2027-06-18T06:00:00.000Z');
  const ask = { source: 'change', moduleKey: 'change' } as const;
  const data = timeline({
    activities: [
      activity('lunch', '2027-06-18T10:30:00.000Z', { type: 'meal' }),
      activity('boat', '2027-06-18T14:00:00.000Z', { status: 'cancelled' }),
    ],
    actions: [
      action('menu', { activityId: 'lunch', kind: 'choose', moduleKey: 'menu' }),
      action('moved', { activityId: 'lunch', ...ask }),
      action('boatMenu', { activityId: 'boat', kind: 'choose', moduleKey: 'menu' }),
      action('off', { activityId: 'boat', ...ask }),
    ],
  });
  const [lunch, boat] = buildPoints(data, now);

  it('comes before what the step asks', () => {
    expect(lunch!.open.map((a) => a.id)).toEqual(['moved', 'menu']);
  });

  it('is all a cancelled step still asks, in To do as well', () => {
    expect(boat!.badge).toBe('cancelled');
    expect(boat!.open.map((a) => a.id)).toEqual(['off']);
    expect(countedActions(data).map((a) => a.id)).toEqual(['menu', 'moved', 'off']);
  });
});
