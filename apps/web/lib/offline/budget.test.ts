import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BUDGET_BYTES,
  clearKeptCopies,
  enforceBudget,
  isTight,
  KEEP_AGAIN_EVENT,
  planEviction,
  TIGHT_MS,
} from './budget';
import { filesToKeep } from './files';

const MB = 1024 * 1024;

describe('the storage budget’s plan', () => {
  const tiles = [
    { key: 'tile-new', size: 4 * MB, at: 300 },
    { key: 'tile-old', size: 4 * MB, at: 100 },
    { key: 'tile-mid', size: 4 * MB, at: 200 },
  ];
  const files = [
    { key: 'cover', size: 2 * MB, at: 0, documentId: null },
    { key: 'ticket-today', size: 3 * MB, at: 0, documentId: 'today' },
    { key: 'insurance', size: 5 * MB, at: 0, documentId: 'insurance' },
    { key: 'map-pdf', size: 8 * MB, at: 0, documentId: 'pinned' },
    { key: 'small-note', size: 1 * MB, at: 0, documentId: 'note' },
  ];
  const plan = (used: number) =>
    planEviction({ used, tiles, files, soon: new Set(['today']), pinned: new Set(['pinned']) });

  it('gives up nothing under the budget', () => {
    expect(plan(BUDGET_BYTES)).toMatchObject({ tiles: [], files: [], freed: 0, tight: false });
  });

  it('lets the least recently used streets go first', () => {
    expect(plan(BUDGET_BYTES + 6 * MB)).toMatchObject({
      tiles: ['tile-old', 'tile-mid'],
      files: [],
      tight: false,
    });
  });

  it('then documents not needed soon, unpinned first and the largest first, never the cover or today’s ticket', () => {
    const p = plan(BUDGET_BYTES + 30 * MB);
    expect(p.tiles).toEqual(['tile-old', 'tile-mid', 'tile-new']);
    expect(p.files).toEqual(['insurance', 'small-note', 'map-pdf']);
    expect(p.tight).toBe(true);
    // However far over, what is needed now stays.
    expect(plan(BUDGET_BYTES + 500 * MB).files).not.toContain('ticket-today');
    expect(plan(BUDGET_BYTES + 500 * MB).files).not.toContain('cover');
  });
});

describe('tight mode in the files kept', () => {
  const now = new Date('2027-06-18T10:00:00Z');
  const timeline = {
    me: { memberId: 'me' },
    trip: {
      id: 't',
      timeZone: 'Europe/Stockholm',
      cover: null,
      sceneSetId: null,
      destinationGeo: null,
    },
    activities: [
      { id: 'boat', startAt: '2027-06-18T14:00:00Z', endAt: null },
      { id: 'later', startAt: '2027-06-25T14:00:00Z', endAt: null },
    ],
  };
  const docs = [
    { id: 'ticket', memberId: 'me', activityId: 'boat', file: {} },
    { id: 'insurance', memberId: 'me', activityId: null, file: {} },
    { id: 'pinned', memberId: 'me', activityId: 'later', file: {} },
  ];
  it('keeps only documents needed soon when over the budget lately', () => {
    const ids = (tight: boolean) =>
      filesToKeep(timeline, docs, undefined, new Set(['pinned']), now, tight).map((r) => r.id);
    expect(ids(false)).toEqual(['ticket', 'insurance', 'pinned']);
    expect(ids(true)).toEqual(['ticket']);
  });
});

class FakeCache {
  entries = new Map<string, Response>();
  async keys() {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
  async match(r: RequestInfo) {
    return this.entries.get(typeof r === 'string' ? r : r.url)?.clone();
  }
  async delete(r: RequestInfo) {
    return this.entries.delete(typeof r === 'string' ? r : r.url);
  }
}

describe('keeping the budget on the phone', () => {
  let stores: Map<string, FakeCache>;
  beforeEach(() => {
    localStorage.clear();
    stores = new Map();
    vi.stubGlobal('caches', {
      open: async (name: string) =>
        stores.get(name) ?? stores.set(name, new FakeCache()).get(name)!,
      delete: async (name: string) => stores.delete(name),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  /** A kept copy, with the size and time the worker and the page write on each. */
  const put = async (cache: string, url: string, size: number, at: string) => {
    const store = stores.get(cache) ?? stores.set(cache, new FakeCache()).get(cache)!;
    store.entries.set(
      url,
      new Response('x', { headers: { 'x-kept-size': String(size), 'x-kept-at': at } }),
    );
  };

  it('measures, gives up what the plan says, and stays tight for a day', async () => {
    await put('kept-tiles', 'https://tiles.test/planet/1/1/1.pbf', 6 * MB, '100');
    await put(
      'kept-files',
      'https://app.test/__kept-file/Document/insurance/full/0',
      5 * MB,
      '2027-06-18T10:00:00Z',
    );
    await put(
      'kept-files',
      'https://app.test/__kept-file/Document/ticket/full/0',
      3 * MB,
      '2027-06-18T10:00:00Z',
    );
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: { estimate: async () => ({ usage: BUDGET_BYTES + 8 * MB, quota: 1e10 }) },
    });
    const plan = await enforceBudget(new Set(['ticket']), new Set());
    expect(plan).toMatchObject({ tiles: ['https://tiles.test/planet/1/1/1.pbf'], tight: true });
    expect(stores.get('kept-tiles')!.entries.size).toBe(0);
    expect([...stores.get('kept-files')!.entries.keys()]).toEqual([
      'https://app.test/__kept-file/Document/ticket/full/0',
    ]);
    expect(isTight()).toBe(true);
    expect(isTight(Date.now() + TIGHT_MS + 1)).toBe(false);
  });

  it('clears the kept copies, keeps nothing tight, and asks to keep again', async () => {
    await put('kept-screens', 'https://app.test/en/trips', 1, '0');
    await put('kept-tiles', 'https://tiles.test/planet/1/1/1.pbf', 1, '0');
    localStorage.setItem('to_budget:tight', String(Date.now()));
    const again = vi.fn();
    window.addEventListener(KEEP_AGAIN_EVENT, again);
    await clearKeptCopies();
    window.removeEventListener(KEEP_AGAIN_EVENT, again);
    expect([...stores.keys()]).toEqual([]);
    expect(isTight()).toBe(false);
    expect(again).toHaveBeenCalledOnce();
  });
});
