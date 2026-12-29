import type { DehydratedState } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { isKeptKey, trimForKeeping } from './keep';

const query = (queryKey: unknown[], data: unknown) =>
  ({
    queryKey,
    queryHash: JSON.stringify(queryKey),
    state: { status: 'success', data, dataUpdatedAt: 1 },
  }) as unknown as DehydratedState['queries'][number];

describe('the day’s companions on the phone', () => {
  it('keeps shared packing items and the passport, only for trips in their window', () => {
    expect(isKeptKey(['trip', 't1', 'packingItems'])).toBe(true);
    expect(isKeptKey(['passport'])).toBe(true);
    expect(isKeptKey(['trip', 't1', 'stories', 'sv'])).toBe(true);
    expect(isKeptKey(['placeStoryOptions', 'a1', 'sv', ''])).toBe(false);
    expect(isKeptKey(['trip', 't1', 'mealChecks'])).toBe(false);
    const trips = [
      {
        id: 'now',
        startDate: '2027-06-17T22:00:00Z',
        endDate: '2027-06-19T22:00:00Z',
        timeZone: 'Europe/Stockholm',
      },
      {
        id: 'old',
        startDate: '2026-01-01T00:00:00Z',
        endDate: '2026-01-03T00:00:00Z',
        timeZone: 'Europe/Stockholm',
      },
    ];
    const kept = trimForKeeping(
      {
        mutations: [],
        queries: [
          query(['trips', 'mine'], trips),
          query(
            ['passport'],
            [
              { id: 'a', tripId: 'now' },
              { id: 'b', tripId: 'old' },
            ],
          ),
          query(['trip', 'now', 'packingItems'], [{ id: 'speaker' }]),
          query(['trip', 'old', 'packingItems'], [{ id: 'kubb' }]),
        ],
      },
      new Date('2027-06-18T10:00:00Z'),
    );
    const byKey = new Map(kept.queries.map((q) => [JSON.stringify(q.queryKey), q.state.data]));
    expect(byKey.get('["passport"]')).toEqual([{ id: 'a', tripId: 'now' }]);
    expect(byKey.get('["trip","now","packingItems"]')).toEqual([{ id: 'speaker' }]);
    expect(byKey.has('["trip","old","packingItems"]')).toBe(false);
  });
});
