import type { PersistedClient } from '@tanstack/react-query-persist-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// IndexedDB, as idb-keyval sees it: one map per store.
const stores = new Map<string, Map<string, string>>();
vi.mock('idb-keyval', () => {
  const of = (store: unknown) => stores.get(store as string)!;
  return {
    createStore: (db: string, name: string) => {
      const id = `${db}/${name}`;
      if (!stores.has(id)) stores.set(id, new Map());
      return id;
    },
    get: async (key: string, store: unknown) => of(store).get(key),
    set: async (key: string, value: string, store: unknown) => void of(store).set(key, value),
    del: async (key: string, store: unknown) => void of(store).delete(key),
    clear: async (store: unknown) => of(store).clear(),
  };
});

const { forgetKeptData, keptPersister, keptSize, restoredAt } = await import('./store');

const trip = {
  id: 't1',
  startDate: '2026-12-24T00:00:00.000+01:00',
  endDate: '2026-12-27T00:00:00.000+01:00',
  timeZone: 'Europe/Stockholm',
  status: 'live',
};

function query(queryKey: unknown[], data: unknown, dataUpdatedAt = 1_000) {
  return {
    queryKey,
    queryHash: JSON.stringify(queryKey),
    state: { data, status: 'success', dataUpdatedAt, fetchStatus: 'idle' },
  };
}

const client = (...queries: ReturnType<typeof query>[]) =>
  ({
    timestamp: Date.now(),
    buster: 'b1',
    clientState: { mutations: [], queries },
  }) as unknown as PersistedClient;

const saved = (userId: string) => {
  const json = [...stores.values()][0]?.get(`queries:${userId}`);
  return json ? (JSON.parse(json) as PersistedClient) : undefined;
};

describe('the kept copy', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-25T10:00:00Z'));
    for (const store of stores.values()) store.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('saves only what the rules keep, under the account, and says how large it was', async () => {
    await keptPersister('u1').persistClient(
      client(
        query(['trips', 'mine'], [trip]),
        query(['trip', 't1', 'timeline'], {
          trip,
          me: { memberId: 'm1' },
          activities: [],
        }),
        query(['trip', 't1', 'chat', 'inbox'], { secret: 'not kept' }),
      ),
    );
    const copy = saved('u1')!;
    expect(copy.clientState.queries.map((q) => q.queryKey)).toEqual([
      ['trips', 'mine'],
      ['trip', 't1', 'timeline'],
    ]);
    expect(JSON.stringify(copy)).not.toContain('not kept');
    expect(keptSize()).toBe(JSON.stringify(copy).length);
    expect(saved('u2')).toBeUndefined();
  });

  it('brings back nothing of a trip whose window closed while the phone was put away', async () => {
    await keptPersister('u1').persistClient(
      client(query(['trips', 'mine'], [trip]), query(['trip', 't1', 'weather'], {}, 7_000)),
    );
    // Three days after the trip's last day: its window closed two days ago.
    vi.setSystemTime(new Date('2026-12-30T10:00:00Z'));
    const restored = await keptPersister('u1').restoreClient();
    expect(restored!.clientState.queries.map((q) => q.queryKey)).toEqual([['trips', 'mine']]);
    expect(restored!.clientState.queries[0]!.state.data).toEqual([]);
  });

  it('remembers when the restored answers arrived, for the notice', async () => {
    await keptPersister('u1').persistClient(
      client(query(['trips', 'mine'], [trip], 4_000), query(['trip', 't1', 'weather'], {}, 9_000)),
    );
    await keptPersister('u1').restoreClient();
    expect(restoredAt()).toBe(9_000);
  });

  it('lets no save scheduled before sign-out bring the data back, until a new sign-in', async () => {
    const before = keptPersister('u1');
    vi.stubGlobal('indexedDB', {});
    await forgetKeptData();
    vi.unstubAllGlobals();
    await before.persistClient(client(query(['trips', 'mine'], [trip])));
    expect(saved('u1')).toBeUndefined();
    // Signed in again: a new persister saves as before.
    await keptPersister('u1').persistClient(client(query(['trips', 'mine'], [trip])));
    expect(saved('u1')).toBeDefined();
  });

  it('forgets everything, for every account', async () => {
    await keptPersister('u1').persistClient(client(query(['trips', 'mine'], [trip])));
    await keptPersister('u2').persistClient(client(query(['trips', 'mine'], [trip])));
    vi.stubGlobal('indexedDB', {});
    await forgetKeptData();
    vi.unstubAllGlobals();
    expect(saved('u1')).toBeUndefined();
    expect(saved('u2')).toBeUndefined();
    expect(keptSize()).toBe(0);
    expect(restoredAt()).toBeNull();
  });
});
