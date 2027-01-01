import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GUIDE_SCREENS, TRIP_SCREENS } from './screens';

/**
 * The service worker keeps only screens its own list allows (public/sw.js,
 * `SCREEN_SUFFIX`): a screen the page asks for and the worker refuses would
 * silently not work offline. The day's companions added five.
 */
describe('the worker and the page agree on the screens to keep', () => {
  it('allows every screen the page lists', () => {
    const worker = readFileSync(join(__dirname, '../../public/sw.js'), 'utf8');
    const source = /const SCREEN_SUFFIX =\s*\/(.+)\/;/.exec(worker)?.[1];
    expect(source).toBeTruthy();
    const suffix = new RegExp(source!);
    for (const screen of [...TRIP_SCREENS, ...GUIDE_SCREENS])
      expect(suffix.test(screen), screen).toBe(true);
    expect(suffix.test('/plan')).toBe(false);
  });
});
