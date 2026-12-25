import { resolve } from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';
import createMDX from '@next/mdx';
import createNextIntlPlugin from 'next-intl/plugin';

// One `.env` at the repository root serves every app in development.
loadEnvConfig(resolve(import.meta.dirname, '../..'));

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');
// The guide's chapters are MDX (content/guide, docs/plans/guide.md 7).
const withMDX = createMDX({ extension: /\.mdx$/ });

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  transpilePackages: ['@trip-organizer/shared'],
  // Security headers, including the nonce-based CSP, are set per request in proxy.ts,
  // which skips files. The service worker gets its own: never cached, and only same-origin code.
  async headers() {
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
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default withNextIntl(withMDX(nextConfig));
