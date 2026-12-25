// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { MAX_TILE_BYTES, TILES_CACHE, workerUrl } from './mapSources';

/**
 * The service worker's map streets (docs/plans/offline.md, step 5, D4), run
 * in a sandbox with a fake cache and network: kept only while a trip is in
 * its window, served offline, least recently used out above 15 MB, dropped
 * with the window and at sign-out; every other request left alone.
 */
const ORIGIN = 'https://app.test';
const TILEJSON = 'https://tiles.test/planet';
const TILE = 'https://tiles.test/planet/20251217/14/9000/4800.pbf';
const GLYPH = 'https://tiles.test/fonts/Noto%20Sans%20Regular/0-255.pbf';
const worker = readFileSync(join(__dirname, '../../public/sw.js'), 'utf8');

class FakeCache {
  entries = new Map<string, Response>();
  private key(r: RequestInfo | URL) {
    return typeof r === 'string' ? new URL(r, ORIGIN).href : r instanceof URL ? r.href : r.url;
  }
  async match(r: RequestInfo | URL) {
    return this.entries.get(this.key(r))?.clone();
  }
  async put(r: RequestInfo | URL, response: Response) {
    this.entries.set(this.key(r), response);
  }
  async delete(r: RequestInfo | URL) {
    return this.entries.delete(this.key(r));
  }
  async keys() {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
  async add() {}
  async addAll() {}
}

const bytes = (n: number, fill = 1) => new Uint8Array(n).fill(fill);
const corsResponse = (body: BodyInit, status = 200) => {
  const response = new Response(body, {
    status,
    headers: { 'content-type': 'application/x-protobuf' },
  });
  Object.defineProperty(response, 'type', { value: 'cors' });
  return response;
};

function start(options: { wait?: number } = {}) {
  const stores = new Map<string, FakeCache>();
  const caches = {
    open: async (name: string) => stores.get(name) ?? stores.set(name, new FakeCache()).get(name)!,
    delete: async (name: string) => stores.delete(name),
    keys: async () => [...stores.keys()],
    match: async (r: RequestInfo) => {
      for (const cache of stores.values()) {
        const hit = await cache.match(r);
        if (hit) return hit;
      }
      return undefined;
    },
  };
  const net = {
    online: true,
    fetched: [] as string[],
    answer: (url: string): Response | Promise<Response> =>
      url.startsWith(ORIGIN) ? new Response('', { status: 404 }) : corsResponse(bytes(1000)),
  };
  const handlers: Record<string, (event: unknown) => void> = {};
  const context = vm.createContext({
    self: {
      location: new URL(
        `${ORIGIN}${workerUrl({ tiles: TILEJSON, glyphs: 'https://tiles.test/fonts/{fontstack}/{range}.pbf' })}`,
      ),
      addEventListener: (type: string, fn: (event: unknown) => void) => (handlers[type] = fn),
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches,
    fetch: async (input: RequestInfo | URL) => {
      const url =
        typeof input === 'string'
          ? new URL(input, ORIGIN).href
          : input instanceof URL
            ? input.href
            : input.url;
      net.fetched.push(url);
      if (!net.online) throw new TypeError('Failed to fetch');
      return net.answer(url);
    },
    Response,
    Request,
    Headers,
    URL,
    URLSearchParams,
    setTimeout: (fn: () => void, ms: number) =>
      setTimeout(fn, ms === 3_000 ? (options.wait ?? 3_000) : ms),
    clearTimeout,
    console,
  });
  vm.runInContext(worker, context);

  const settle = async (pending: Promise<unknown>[]) => {
    for (let done = 0; done < pending.length;) {
      const batch = pending.slice(done);
      done = pending.length;
      await Promise.all(batch);
    }
  };
  const request = async (url: string) => {
    let answer: Promise<Response> | undefined;
    const pending: Promise<unknown>[] = [];
    handlers.fetch!({
      request: new Request(url),
      respondWith: (p: Promise<Response>) => (answer = Promise.resolve(p)),
      waitUntil: (p: Promise<unknown>) => pending.push(p),
    });
    const response = answer ? await answer : undefined;
    await settle(pending);
    return response;
  };
  const message = async (data: unknown) => {
    const pending: Promise<unknown>[] = [];
    handlers.message!({ data, waitUntil: (p: Promise<unknown>) => pending.push(p) });
    await settle(pending);
  };
  const tiles = () => stores.get(TILES_CACHE)?.entries ?? new Map<string, Response>();
  return { request, message, net, tiles, stores, context: context as Record<string, unknown> };
}

const inWindow = {
  type: 'keep-screens',
  locale: 'en',
  trips: [
    {
      id: 'trip1',
      start: '2027-06-17T22:00:00Z',
      end: '2027-06-20T22:00:00Z',
      until: '2099-01-01T00:00:00Z',
      screens: ['', '/map'],
    },
  ],
};

describe('the map’s streets in the service worker', () => {
  it('leaves every request that is not the map’s alone', async () => {
    const w = start();
    expect(await w.request('https://parse.test/parse/classes/Trip')).toBeUndefined();
    expect(await w.request('https://elsewhere.test/14/9000/4800.pbf')).toBeUndefined();
    expect(await w.request(`${ORIGIN}/api/thing`)).toBeUndefined();
  });

  it('passes the map through, keeping nothing, while no trip is in its window', async () => {
    const w = start();
    const response = await w.request(TILE);
    expect(response?.status).toBe(200);
    expect(w.tiles().size).toBe(0);
  });

  it('keeps the tiles, fonts and index the member looked at, and serves them offline', async () => {
    const w = start();
    await w.message(inWindow);
    for (const url of [TILEJSON, TILE, GLYPH]) await w.request(url);
    expect([...w.tiles().keys()].sort()).toEqual([GLYPH, TILEJSON, TILE].sort());
    expect(w.tiles().get(TILE)!.headers.get('x-kept-size')).toBe('1000');
    w.net.online = false;
    const offline = await w.request(TILE);
    expect(offline?.status).toBe(200);
    expect((await offline!.arrayBuffer()).byteLength).toBe(1000);
    // Not kept: offline it fails as before, and the map shows plain land there.
    await expect(w.request('https://tiles.test/planet/20251217/14/1/1.pbf')).rejects.toThrow();
  });

  it('shows the copy when the tile server errs or keeps the member waiting', async () => {
    const w = start({ wait: 20 });
    await w.message(inWindow);
    await w.request(TILE);
    w.net.answer = () => corsResponse('', 500);
    expect((await w.request(TILE))?.status).toBe(200);
    w.net.answer = () => new Promise<Response>(() => {});
    const slow = await w.request(TILE);
    expect((await slow!.arrayBuffer()).byteLength).toBe(1000);
  });

  it('lets the least recently used go first above 15 MB', async () => {
    const w = start();
    await w.message(inWindow);
    const cache = await (w.stores.get(TILES_CACHE) ??
      (await w.request(TILE), w.stores.get(TILES_CACHE)))!;
    cache.entries.clear();
    const MB = 1024 * 1024;
    for (let i = 1; i <= 20; i++)
      await cache.put(
        `https://tiles.test/planet/v/10/${i}/1.pbf`,
        new Response(bytes(8), { headers: { 'x-kept-at': String(i), 'x-kept-size': String(MB) } }),
      );
    const left = await (w.context.trimTiles as () => Promise<number>)();
    expect(left).toBeLessThanOrEqual(MAX_TILE_BYTES);
    expect(cache.entries.size).toBe(15);
    expect(cache.entries.has('https://tiles.test/planet/v/10/1/1.pbf')).toBe(false);
    expect(cache.entries.has('https://tiles.test/planet/v/10/20/1.pbf')).toBe(true);
  });

  it('drops every street when no trip is in its window, and at sign-out', async () => {
    const w = start();
    await w.message(inWindow);
    await w.request(TILE);
    expect(w.tiles().size).toBe(1);
    await w.message({ ...inWindow, trips: [] });
    expect(w.stores.has(TILES_CACHE)).toBe(false);
    await w.message(inWindow);
    await w.request(TILE);
    await w.message({ type: 'forget' });
    expect(w.stores.has(TILES_CACHE)).toBe(false);
  });

  it('takes only https map addresses from its URL (http only on this machine)', () => {
    const { context } = start();
    const config = context.mapConfig as (p: URLSearchParams) => unknown;
    expect(config(new URLSearchParams('tiles=javascript:alert(1)'))).toBeNull();
    expect(config(new URLSearchParams('tiles=http://tiles.example/planet'))).toBeNull();
    expect(config(new URLSearchParams('tiles=http://localhost:8080/planet'))).toMatchObject({
      tilejson: 'http://localhost:8080/planet',
    });
  });
});
