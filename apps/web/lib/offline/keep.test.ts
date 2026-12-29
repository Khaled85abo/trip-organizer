import type { DehydratedState } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { addDays, inKeepWindow, isKeptKey, newestKept, trimForKeeping } from './keep';

const NOW = new Date('2026-12-25T10:00:00Z');

/** A trip whose days are given as local dates, stored as local midnight like the app does. */
function trip(id: string, start: string, end: string, over: Record<string, unknown> = {}) {
  return {
    id,
    startDate: `${start}T00:00:00.000+01:00`,
    endDate: `${end}T00:00:00.000+01:00`,
    timeZone: 'Europe/Stockholm',
    status: 'live',
    ...over,
  };
}

type Query = DehydratedState['queries'][number];

function query(queryKey: unknown[], data: unknown, over: Partial<Query['state']> = {}): Query {
  return {
    queryKey,
    queryHash: JSON.stringify(queryKey),
    dehydratedAt: NOW.getTime(),
    state: {
      data,
      dataUpdateCount: 1,
      dataUpdatedAt: NOW.getTime() - 60_000,
      error: null,
      errorUpdateCount: 0,
      errorUpdatedAt: 0,
      fetchFailureCount: 0,
      fetchFailureReason: null,
      fetchMeta: null,
      isInvalidated: false,
      status: 'success',
      fetchStatus: 'idle',
      ...over,
    },
  } as Query;
}

const state = (...queries: Query[]): DehydratedState => ({ mutations: [], queries });
const keys = (s: DehydratedState) => s.queries.map((q) => q.queryKey);

describe('addDays', () => {
  it('moves a calendar date across months and years', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
});

describe('inKeepWindow', () => {
  it('opens 2 days before the trip and closes 1 day after it, in the trip’s own days', () => {
    expect(inKeepWindow(trip('a', '2026-12-27', '2027-01-03'), NOW)).toBe(true);
    expect(inKeepWindow(trip('b', '2026-12-28', '2027-01-03'), NOW)).toBe(false);
    expect(inKeepWindow(trip('c', '2026-12-20', '2026-12-24'), NOW)).toBe(true);
    expect(inKeepWindow(trip('d', '2026-12-20', '2026-12-23'), NOW)).toBe(false);
    expect(inKeepWindow(trip('e', '2026-12-25', '2026-12-25'), NOW)).toBe(true);
  });

  it('counts days where the trip is: past midnight in Auckland, the day after has begun', () => {
    // 25 Dec 12:00 UTC is 26 Dec 01:00 in Auckland: a trip that ended there on the 24th is done.
    const auckland = {
      startDate: '2026-12-19T11:00:00.000Z',
      endDate: '2026-12-23T11:00:00.000Z',
      timeZone: 'Pacific/Auckland',
    };
    expect(inKeepWindow(auckland, new Date('2026-12-25T10:00:00Z'))).toBe(true);
    expect(inKeepWindow(auckland, new Date('2026-12-25T12:00:00Z'))).toBe(false);
  });

  it('never keeps drafts or archived trips', () => {
    expect(inKeepWindow(trip('a', '2026-12-25', '2026-12-26', { status: 'draft' }), NOW)).toBe(
      false,
    );
    expect(inKeepWindow(trip('a', '2026-12-25', '2026-12-26', { status: 'archived' }), NOW)).toBe(
      false,
    );
    expect(inKeepWindow(trip('a', '2026-12-25', '2026-12-26', { status: 'planning' }), NOW)).toBe(
      true,
    );
  });
});

describe('isKeptKey', () => {
  it('keeps the member’s own view of a trip', () => {
    expect(isKeptKey(['trips', 'mine'])).toBe(true);
    for (const kind of ['timeline', 'documents', 'directory', 'weather']) {
      expect(isKeptKey(['trip', 't1', kind])).toBe(true);
    }
    expect(isKeptKey(['trip', 't1', 'routes', 'walk:59.1,18.0>59.2,18.1'])).toBe(true);
  });

  it('never keeps chat, photos, positions, help, organizer tools or signed file links', () => {
    for (const key of [
      ['trip', 't1', 'chat', 'inbox'],
      ['trip', 't1', 'photos'],
      ['trip', 't1', 'locationShares'],
      ['trip', 't1', 'help'],
      ['report', 'a1'],
      ['notifications'],
      ['profile', 'u1'],
      ['file', 'Document', 'd1', 'full', false],
      ['trips', 'mine', 'extra'],
    ]) {
      expect(isKeptKey(key)).toBe(false);
    }
  });
});

describe('trimForKeeping', () => {
  const now = trip('now', '2026-12-24', '2026-12-30');
  const later = trip('later', '2027-02-01', '2027-02-05');
  const timeline = (tripInfo: ReturnType<typeof trip>) => ({
    trip: tripInfo,
    me: { memberId: 'me' },
    activities: [
      { id: 'today', startAt: '2026-12-25T18:00:00Z', endAt: '2026-12-25T21:00:00Z' },
      { id: 'in3days', startAt: '2026-12-28T09:00:00Z', endAt: null },
      { id: 'yesterday', startAt: '2026-12-24T08:00:00Z', endAt: '2026-12-24T09:00:00Z' },
    ],
  });

  it('keeps the trip list to the trips in their window', () => {
    const kept = trimForKeeping(state(query(['trips', 'mine'], [now, later])), NOW);
    expect((kept.queries[0]!.state.data as { id: string }[]).map((t) => t.id)).toEqual(['now']);
  });

  it('keeps a trip’s queries only while it is in its window, and nothing else', () => {
    const kept = trimForKeeping(
      state(
        query(['trips', 'mine'], [now, later]),
        query(['trip', 'now', 'timeline'], timeline(now)),
        query(['trip', 'now', 'weather'], { places: [] }),
        query(['trip', 'now', 'chat', 'inbox'], { group: {} }),
        query(['trip', 'later', 'timeline'], timeline(later)),
        query(['trip', 'later', 'weather'], { places: [] }),
        query(['trip', 'unknown', 'weather'], { places: [] }),
      ),
      NOW,
    );
    expect(keys(kept)).toEqual([
      ['trips', 'mine'],
      ['trip', 'now', 'timeline'],
      ['trip', 'now', 'weather'],
    ]);
  });

  it('knows a trip’s dates from its timeline alone', () => {
    const kept = trimForKeeping(
      state(
        query(['trip', 'now', 'timeline'], timeline(now)),
        query(['trip', 'now', 'directory'], []),
      ),
      NOW,
    );
    expect(keys(kept)).toHaveLength(2);
  });

  it('keeps the member’s documents and the group’s, by time, never another member’s', () => {
    const docs = [
      { id: 'mine-today', memberId: 'me', activityId: 'today' },
      { id: 'group-today', memberId: null, activityId: 'today' },
      { id: 'theirs-today', memberId: 'someone', activityId: 'today' },
      { id: 'mine-in3days', memberId: 'me', activityId: 'in3days' },
      { id: 'mine-yesterday', memberId: 'me', activityId: 'yesterday' },
      { id: 'insurance', memberId: 'me', activityId: null },
      { id: 'hidden-activity', memberId: null, activityId: 'not-in-my-timeline' },
    ];
    const kept = trimForKeeping(
      state(
        query(['trip', 'now', 'timeline'], timeline(now)),
        query(['trip', 'now', 'documents'], docs),
      ),
      NOW,
    );
    // Gone: someone else's ticket; one for a step 71 h away (kept from 48 h before);
    // one for a step that ended 25 h ago (kept until 24 h after).
    expect((kept.queries[1]!.state.data as { id: string }[]).map((d) => d.id)).toEqual([
      'mine-today',
      'group-today',
      'insurance',
      'hidden-activity',
    ]);
  });

  it('keeps the weather of today and the next 2 days, in the trip’s days, at each place', () => {
    const days = (dates: string[]) => dates.map((date) => ({ date, hours: [{ at: date }] }));
    const weather = {
      enabled: true,
      timeZone: 'Europe/Stockholm',
      today: '2026-12-20',
      places: [
        {
          key: 'a',
          days: days(['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28']),
        },
        { key: 'past', days: days(['2026-12-20', '2026-12-21']) },
      ],
    };
    const kept = trimForKeeping(
      state(
        query(['trip', 'now', 'timeline'], timeline(now)),
        query(['trip', 'now', 'weather'], weather),
      ),
      NOW,
    );
    const places = (kept.queries[1]!.state.data as typeof weather).places;
    expect(places.map((p) => [p.key, p.days.map((d) => d.date)])).toEqual([
      ['a', ['2026-12-25', '2026-12-26', '2026-12-27']],
    ]);
  });

  it('keeps a pinned document for the whole window, but never another member’s', () => {
    const kept = trimForKeeping(
      state(
        query(['trip', 'now', 'timeline'], timeline(now)),
        query(
          ['trip', 'now', 'documents'],
          [
            { id: 'mine-in3days', memberId: 'me', activityId: 'in3days' },
            { id: 'theirs-pinned', memberId: 'someone', activityId: null },
          ],
        ),
      ),
      NOW,
      new Set(['mine-in3days', 'theirs-pinned']),
    );
    expect((kept.queries[1]!.state.data as { id: string }[]).map((d) => d.id)).toEqual([
      'mine-in3days',
    ]);
  });

  it('keeps no documents without the timeline that says whose they are', () => {
    const kept = trimForKeeping(
      state(
        query(['trips', 'mine'], [now]),
        query(['trip', 'now', 'documents'], [{ id: 'd', memberId: null, activityId: null }]),
      ),
      NOW,
    );
    expect(keys(kept)).toEqual([['trips', 'mine']]);
  });

  it('keeps only answers: no failures, nothing pending, no writes', () => {
    const kept = trimForKeeping(
      {
        mutations: [
          { mutationKey: ['x'], state: {} } as unknown as DehydratedState['mutations'][number],
        ],
        queries: [
          query(['trip', 'now', 'timeline'], timeline(now)),
          query(['trip', 'now', 'weather'], undefined, { status: 'pending' }),
          query(['trip', 'now', 'directory'], undefined, { status: 'error' }),
        ],
      },
      NOW,
    );
    expect(keys(kept)).toEqual([['trip', 'now', 'timeline']]);
    expect(kept.mutations).toEqual([]);
  });
});

describe('newestKept', () => {
  it('is when the newest kept answer arrived', () => {
    expect(newestKept(state())).toBeNull();
    expect(
      newestKept(
        state(
          query(['a'], 1, { dataUpdatedAt: 1_000 }),
          query(['b'], 1, { dataUpdatedAt: 5_000 }),
          query(['c'], 1, { dataUpdatedAt: 3_000 }),
        ),
      ),
    ).toBe(5_000);
  });
});
