import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { TILES_CACHE, workerUrl } from './mapSources';

/**
 * The app's service worker (public/sw.js) in a sandbox with a fake cache and
 * network, for its tests: what it keeps, and what it answers without signal.
 */
export const ORIGIN = 'https://app.test';
export const TILEJSON = 'https://tiles.test/planet';
export const TILE = 'https://tiles.test/planet/20251217/14/9000/4800.pbf';
export const GLYPH = 'https://tiles.test/fonts/Noto%20Sans%20Regular/0-255.pbf';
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

export const bytes = (n: number, fill = 1) => new Uint8Array(n).fill(fill);
export const corsResponse = (body: BodyInit, status = 200) => {
  const response = new Response(body, {
    status,
    headers: { 'content-type': 'application/x-protobuf' },
  });
  Object.defineProperty(response, 'type', { value: 'cors' });
  return response;
};

export function startWorker(options: { wait?: number } = {}) {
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

export const inWindow = {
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
