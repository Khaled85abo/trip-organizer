import { resolve } from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// One `.env` at the repository root serves every app in development.
loadEnvConfig(resolve(import.meta.dirname, '../..'));

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  transpilePackages: ['@trip-organizer/shared'],
  // Security headers, including the nonce-based CSP, are set per request in proxy.ts.
};

export default withNextIntl(nextConfig);
