import { resolve } from 'node:path';
import { loadEnvConfig } from '@next/env';
import maplibre from 'maplibre-gl/package.json';
import type { NextConfig } from 'next';
import createMDX from '@next/mdx';
import createNextIntlPlugin from 'next-intl/plugin';
import { movedPages } from './lib/guide/topics';
import { mapOrigins, resolveMapSources } from './lib/offline/mapSources';

// One `.env` at the repository root serves every app in development.
loadEnvConfig(resolve(import.meta.dirname, '../..'));

const KEEP = 'public, max-age=31536000, immutable';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');
// The guide's topics are MDX (content/guide, docs/plans/guide.md 7).
const withMDX = createMDX({ extension: /\.mdx$/ });

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  transpilePackages: ['@trip-organizer/shared'],
  env: {
    // Ties what the phone keeps for offline use to the build that wrote it
    // (lib/offline/store.ts): a new build drops the old copy instead of reading
    // data shaped for other code. New code only arrives online, so it refetches at once.
    BUILD_STAMP: process.env.BUILD_STAMP ?? new Date().toISOString(),
    // In the address of the map's worker (components/map/loadMap.ts).
    MAPLIBRE_VERSION: maplibre.version,
  },
  experimental: {
    // A tab tapped without a connection waits on the screen that is open and
    // opens once the connection is back, instead of falling back to a full
    // page load that ends on the offline page and drops what was shown.
    useOffline: true,
  },
  // The guide's first addresses, in old emails and saved pages (lib/guide/topics.ts).
  async redirects() {
    return Object.entries(movedPages).map(([from, to]) => ({
      source: `/:locale/guide/${from}`,
      destination: `/:locale/guide/${to}`,
      permanent: true,
    }));
  },
  // Security headers, including the nonce-based CSP, are set per request in proxy.ts,
  // which skips files. The service worker gets its own: never cached, only same-origin code,
  // and connections to the app and the map's hosts.
  async headers() {
    // The worker keeps the map's streets (docs/plans/offline.md, step 5): it may fetch from
    // the map's hosts, and nothing else beyond the app's own origin.
    const map = mapOrigins(
      resolveMapSources({
        tiles: process.env.NEXT_PUBLIC_MAP_TILES_URL,
        glyphs: process.env.NEXT_PUBLIC_MAP_GLYPHS_URL,
      }),
    );
    return [
      // The map's worker fetches tiles and fonts from their host: it sends no
      // Referer either (docs/plans/security-review-2.md, S60). The proxy, which
      // sets this on pages, skips static files.
      {
        source: '/vendor/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
      // Addresses that change with what they hold: the map's worker by its version, the
      // guide's pictures by their content. Every live screen asks for them again.
      {
        source: '/vendor/:path*',
        has: [{ type: 'query', key: 'v' }],
        headers: [{ key: 'Cache-Control', value: KEEP }],
      },
      { source: '/guide/media/:path*', headers: [{ key: 'Cache-Control', value: KEEP }] },
      {
        source: '/guide/map/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          {
            key: 'Content-Security-Policy',
            value: `default-src 'self'; script-src 'self'; connect-src ${["'self'", ...map].join(' ')}`,
          },
        ],
      },
    ];
  },
};

export default withNextIntl(withMDX(nextConfig));
