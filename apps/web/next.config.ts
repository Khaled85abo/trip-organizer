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
