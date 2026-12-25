import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GLYPHS,
  DEFAULT_TILES,
  mapOrigins,
  resolveMapSources,
  workerUrl,
} from './mapSources';

describe('the map’s sources', () => {
  it('default to OpenFreeMap, and tiles can be turned off', () => {
    expect(resolveMapSources({})).toEqual({ tiles: DEFAULT_TILES, glyphs: DEFAULT_GLYPHS });
    expect(resolveMapSources({ tiles: 'off' }).tiles).toBeNull();
  });

  it('travel in the worker’s address and open its policy to their hosts only', () => {
    const own = {
      tiles: 'https://maps.example/tiles.json',
      glyphs: 'https://fonts.example/{fontstack}/{range}.pbf',
    };
    const url = new URL(workerUrl(own), 'https://app.test');
    expect(url.pathname).toBe('/sw.js');
    expect(url.searchParams.get('tiles')).toBe(own.tiles);
    expect(url.searchParams.get('glyphs')).toBe(own.glyphs);
    expect(mapOrigins(own)).toEqual(['https://maps.example', 'https://fonts.example']);
    expect(mapOrigins(resolveMapSources({}))).toEqual(['https://tiles.openfreemap.org']);
    expect(workerUrl({ tiles: null, glyphs: DEFAULT_GLYPHS })).not.toContain('tiles=');
  });
});
