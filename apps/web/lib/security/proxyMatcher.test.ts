// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { allLocales } from '@trip-organizer/shared';

// Next's own reading of a proxy matcher, as the build does (not in its public types).
const { getMiddlewareMatchers } = createRequire(import.meta.url)(
  'next/dist/build/analysis/get-page-static-info.js',
) as { getMiddlewareMatchers: (matcher: string[], config: unknown) => { regexp: string }[] };

/**
 * The proxy sets the CSP and the other security headers. It must run for every
 * page, including ids with a dot in them, and may skip static files only
 * (docs/plans/security-review-2.md, S28).
 */
// Read from the source, as Next does: the matcher must be a literal there.
const source = readFileSync(resolve(import.meta.dirname, '../../proxy.ts'), 'utf8');
const literal = source.match(/matcher:\s*(\[[\s\S]*?\]),\n\};/)?.[1];
const matcher = runInNewContext(literal ?? '[]') as string[];
const matchers = getMiddlewareMatchers(matcher, { basePath: '' });
const runs = (path: string) => matchers.some((m) => new RegExp(m.regexp).test(path));

describe('the proxy matcher', () => {
  it('is read from proxy.ts', () => expect(matcher.length).toBe(2));

  it('runs for pages, whatever their ids look like', () => {
    for (const path of [
      '/',
      '/en',
      '/en/trips',
      '/en/trips/abc123',
      '/en/trips/x.y',
      '/en/trips/abc123/activity/def.x',
      '/en/trips/abc123/chat/organizers/m1.a',
      '/sv/p/token.with.dots',
      '/en/invite/abc.def',
      '/api/health',
    ]) {
      expect(runs(path), path).toBe(true);
    }
  });

  it('covers every locale', () => {
    for (const locale of allLocales) expect(runs(`/${locale}/trips/x.y`), locale).toBe(true);
  });

  it('skips the static files in public/', () => {
    const publicDir = resolve(import.meta.dirname, '../../public');
    for (const entry of readdirSync(publicDir, { withFileTypes: true })) {
      const path = entry.isDirectory() ? `/${entry.name}/file.webp` : `/${entry.name}`;
      expect(runs(path), path).toBe(false);
    }
    expect(runs('/_next/static/chunks/main.js')).toBe(false);
    expect(runs('/manifest.webmanifest')).toBe(false);
  });
});
