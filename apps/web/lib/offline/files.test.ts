import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FileUrl } from '@/lib/files/urls';
import {
  filesToKeep,
  forgetKeptFiles,
  keepFiles,
  keptFileUrls,
  type FileUrlsFetcher,
  type FilesTimeline,
} from './files';

const NOW = new Date('2026-12-25T10:00:00Z');

// ——— Cache Storage, in memory ———
const stores = new Map<string, Map<string, Response>>();
const pathOf = (key: RequestInfo | URL) =>
  new URL(
    typeof key === 'string' ? key : key instanceof URL ? key.href : key.url,
    'http://app.test',
  ).pathname;
function fakeCache(name: string) {
  if (!stores.has(name)) stores.set(name, new Map());
  const map = stores.get(name)!;
  return {
    match: async (key: RequestInfo | URL) => map.get(pathOf(key))?.clone(),
    put: async (key: RequestInfo | URL, response: Response) => void map.set(pathOf(key), response),
    delete: async (key: RequestInfo | URL) => map.delete(pathOf(key)),
    keys: async () => [...map.keys()].map((path) => new Request(`http://app.test${path}`)),
  };
}

// A text body: Node's Response cannot read jsdom's Blob.
const bytes = (type: string, size = 10) =>
  new Response('x'.repeat(size), { headers: { 'content-type': type } });

beforeEach(() => {
  stores.clear();
  vi.stubGlobal('caches', {
    open: async (name: string) => fakeCache(name),
    delete: async (name: string) => stores.delete(name),
  });
});
afterEach(() => vi.unstubAllGlobals());

// ——— Which files ———
const timeline = (over: Partial<FilesTimeline['trip']> = {}): FilesTimeline => ({
  trip: {
    id: 't1',
    timeZone: 'Europe/Stockholm',
    cover: { width: 2048 },
    sceneSetId: 'set1',
    destinationGeo: { lat: 33.51, lng: 36.29 },
    ...over,
  },
  me: { memberId: 'me' },
  activities: [
    { id: 'tonight', startAt: '2026-12-25T18:00:00Z', endAt: '2026-12-25T21:00:00Z' },
    { id: 'monday', startAt: '2026-12-28T09:00:00Z', endAt: null },
    { id: 'in-a-week', startAt: '2027-01-01T09:00:00Z', endAt: null },
  ],
});

/** Weather where every hour of a day has one condition, so each day shows its own plate. */
function weather(days: Record<string, 'clear' | 'rain' | 'snow'>) {
  return {
    enabled: true,
    timeZone: 'Europe/Stockholm',
    today: '2026-12-25',
    places: [
      {
        key: '33.51,36.29',
        place: { lat: 33.51, lng: 36.29 },
        days: Object.entries(days).map(([date, condition]) => ({
          date,
          sunrise: `${date}T05:00:00Z`,
          sunset: `${date}T15:00:00Z`,
          hours: Array.from({ length: 24 }, (_, h) => ({
            at: `${date}T${String(h).padStart(2, '0')}:00:00Z`,
            tempC: condition === 'snow' ? -2 : 8,
            condition,
            intensity: condition === 'clear' ? null : 'moderate',
            isDay: h >= 5 && h < 15,
            windMs: 2,
            gustMs: 3,
            precipMm: condition === 'clear' ? 0 : 2,
            precipChance: 80,
            source: 'forecast',
          })),
        })),
      },
    ],
  } as Parameters<typeof filesToKeep>[2];
}

describe('filesToKeep', () => {
  it('keeps the cover and only the plates of the next days’ steps', () => {
    const refs = filesToKeep(
      timeline(),
      [],
      weather({ '2026-12-25': 'snow', '2026-12-28': 'rain', '2027-01-01': 'clear' }),
      new Set(),
      NOW,
    );
    expect(refs[0]).toEqual({ className: 'Trip', id: 't1', variant: 'full' });
    const plates = refs.find((r) => r.className === 'SceneSet')!;
    expect(plates.id).toBe('set1');
    // Tonight's snow; Monday is 3 days on and next week further: their plates are not kept.
    expect(plates.slots).toHaveLength(1);
    expect(plates.slots![0]).toMatch(/snow/);
  });

  it('keeps no plates without weather or a scene set, and no cover without one', () => {
    expect(
      filesToKeep(timeline({ cover: null, sceneSetId: null }), [], undefined, new Set(), NOW),
    ).toEqual([]);
    expect(filesToKeep(timeline({ cover: null }), [], undefined, new Set(), NOW)).toEqual([]);
  });

  it('keeps the files of the documents kept: by time, pinned, never another member’s', () => {
    const doc = (id: string, memberId: string | null, activityId: string | null, file = true) => ({
      id,
      memberId,
      activityId,
      file: file ? { name: `${id}.pdf` } : null,
    });
    const refs = filesToKeep(
      timeline({ cover: null, sceneSetId: null }),
      [
        doc('tonight-ticket', 'me', 'tonight'),
        doc('group-tonight', null, 'tonight'),
        doc('theirs', 'someone', 'tonight'),
        doc('next-week', 'me', 'in-a-week'),
        doc('pinned-next-week', 'me', 'in-a-week'),
        doc('code-only', 'me', 'tonight', false),
      ],
      undefined,
      new Set(['pinned-next-week', 'theirs']),
      NOW,
    );
    expect(refs.map((r) => r.id)).toEqual(['tonight-ticket', 'group-tonight', 'pinned-next-week']);
    expect(refs.every((r) => r.className === 'Document' && r.variant === 'full')).toBe(true);
  });
});

// ——— The copy ———
const file = (id: string, over: Partial<FileUrl> = {}): FileUrl => ({
  url: `https://files.test/bucket/${id}.webp?X-Amz-Signature=abc`,
  contentType: 'image/webp',
  size: 10,
  width: 2048,
  ...over,
});

describe('keepFiles', () => {
  it('fetches what is missing, keeps it under a stable name, and answers the size', async () => {
    const fetchMock = vi.fn(async () => bytes('image/webp', 12));
    vi.stubGlobal('fetch', fetchMock);
    const urls: FileUrlsFetcher = async () => ({ t1: [file('cover')] });
    const kept = await keepFiles([{ className: 'Trip', id: 't1', variant: 'full' }], urls);
    expect(kept).toEqual({ files: 1, bytes: 12 });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://files.test/bucket/cover.webp?X-Amz-Signature=abc',
      expect.objectContaining({ mode: 'cors', credentials: 'omit' }),
    );
    const stored = await (await caches.open('kept-files')).match('/__kept-file/Trip/t1/full/0');
    expect(stored!.headers.get('content-type')).toBe('image/webp');
    expect(stored!.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    expect(stored!.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('does not fetch a file again while it is the same, and does when it changed', async () => {
    const fetchMock = vi.fn(async () => bytes('image/webp'));
    vi.stubGlobal('fetch', fetchMock);
    const ref = { className: 'Trip' as const, id: 't1', variant: 'full' as const };
    await keepFiles([ref], async () => ({ t1: [file('cover')] }));
    // A new signature for the same stored file: nothing to fetch.
    await keepFiles([ref], async () => ({
      t1: [file('cover', { url: 'https://files.test/bucket/cover.webp?X-Amz-Signature=new' })],
    }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // A new cover: a new stored file.
    await keepFiles([ref], async () => ({ t1: [file('cover-2')] }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps only the plates named, and nothing that could run on the app’s origin', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => bytes(url.includes('.html') ? 'text/html' : 'image/webp')),
    );
    await keepFiles(
      [
        { className: 'SceneSet', id: 's1', variant: 'full', slots: ['snow-day'] },
        { className: 'Document', id: 'd1', variant: 'full' },
      ],
      async (className): Promise<Record<string, FileUrl[]>> =>
        className === 'SceneSet'
          ? { s1: [file('clear', { slot: 'clear-day' }), file('snow', { slot: 'snow-day' })] }
          : {
              d1: [
                file('page', {
                  url: 'https://files.test/bucket/page.html',
                  contentType: 'image/webp',
                }),
              ],
            },
    );
    const keys = (await (await caches.open('kept-files')).keys()).map(
      (r) => new URL(r.url).pathname,
    );
    // The snow plate keeps its place (1) in the set; the HTML is refused once its bytes say so.
    expect(keys).toEqual(['/__kept-file/SceneSet/s1/full/1']);
  });

  it('drops what is no longer wanted, but keeps a group whose links could not be had', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => bytes('application/pdf')),
    );
    const ticket = { className: 'Document' as const, id: 'd1', variant: 'full' as const };
    const cover = { className: 'Trip' as const, id: 't1', variant: 'full' as const };
    await keepFiles([ticket, cover], async (className): Promise<Record<string, FileUrl[]>> =>
      className === 'Document'
        ? { d1: [file('ticket', { contentType: 'application/pdf' })] }
        : { t1: [file('cover')] },
    );
    // Offline for documents: the ticket stays. The cover is no longer wanted: it goes.
    await keepFiles([ticket], async () => {
      throw new Error('offline');
    });
    const keys = (await (await caches.open('kept-files')).keys()).map(
      (r) => new URL(r.url).pathname,
    );
    expect(keys).toEqual(['/__kept-file/Document/d1/full/0']);
    const pdf = await (await caches.open('kept-files')).match(keys[0]!);
    // A PDF needs the browser's viewer: no sandbox, as the file server serves it.
    expect(pdf!.headers.get('content-security-policy')).toBeNull();
  });
});

describe('keptFileUrls', () => {
  it('answers the kept files like fileUrls, at the worker’s path when one serves the page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => bytes('image/webp')),
    );
    await keepFiles([{ className: 'SceneSet', id: 's1', variant: 'full' }], async () => ({
      s1: [file('a', { slot: 'clear-day' }), file('b', { slot: 'snow-day', dominant: '#ccd' })],
    }));
    vi.stubGlobal('navigator', { serviceWorker: { controller: {} } });
    const files = await keptFileUrls('SceneSet', 's1', 'full');
    expect(files).toEqual([
      {
        contentType: 'image/webp',
        size: 10,
        width: 2048,
        slot: 'clear-day',
        url: '/__kept-file/SceneSet/s1/full/0',
      },
      {
        contentType: 'image/webp',
        size: 10,
        width: 2048,
        slot: 'snow-day',
        dominant: '#ccd',
        url: '/__kept-file/SceneSet/s1/full/1',
      },
    ]);
    expect(await keptFileUrls('SceneSet', 'other', 'full')).toBeNull();
  });

  it('answers blobs without a worker (development)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => bytes('image/webp')),
    );
    await keepFiles([{ className: 'Trip', id: 't1', variant: 'full' }], async () => ({
      t1: [file('cover')],
    }));
    vi.stubGlobal('navigator', {});
    const createObjectURL = vi.fn(() => 'blob:app/1');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const [kept] = (await keptFileUrls('Trip', 't1', 'full'))!;
    expect(kept!.url).toBe('blob:app/1');
    await forgetKeptFiles();
    expect(await keptFileUrls('Trip', 't1', 'full')).toBeNull();
  });
});
