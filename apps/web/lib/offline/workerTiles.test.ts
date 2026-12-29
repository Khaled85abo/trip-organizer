// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { MAX_TILE_BYTES, TILES_CACHE } from './mapSources';
import {
  bytes,
  corsResponse,
  GLYPH,
  inWindow,
  ORIGIN,
  startWorker as start,
  TILE,
  TILEJSON,
} from './workerSandbox';

/**
 * The service worker's map streets (docs/plans/offline.md, step 5, D4), run
 * in a sandbox with a fake cache and network: kept only while a trip is in
 * its window, served offline, least recently used out above 15 MB, dropped
 * with the window and at sign-out; every other request left alone.
 */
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
