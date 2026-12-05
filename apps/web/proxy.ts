import { NextRequest, NextResponse } from 'next/server';
import createIntlMiddleware from 'next-intl/middleware';
import { routing } from '@/i18n/routing';
import { publicEnv } from '@/lib/env';
import { contentSecurityPolicy, securityHeaders } from '@/lib/security/headers';

const handleI18nRouting = createIntlMiddleware(routing);

/**
 * Runs before every page: a fresh CSP nonce per request (Next.js applies it to
 * its own scripts), the security headers, and locale routing.
 */
export default function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const https =
    request.nextUrl.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  const csp = contentSecurityPolicy({
    nonce,
    parseServerUrl: publicEnv.parseServerUrl,
    liveQueryUrl: publicEnv.parseLiveQueryUrl,
    keycloakIssuer: publicEnv.keycloakIssuer,
    dev: process.env.NODE_ENV !== 'production',
    filesOrigin: publicEnv.filesOrigin,
    mapTilesUrl: publicEnv.mapTilesUrl,
    mapGlyphsUrl: publicEnv.mapGlyphsUrl,
    https,
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('content-security-policy', csp);

  const isApi = request.nextUrl.pathname.startsWith('/api/');
  const response = isApi
    ? NextResponse.next({ request: { headers: requestHeaders } })
    : handleI18nRouting(new NextRequest(request, { headers: requestHeaders }));

  for (const [name, value] of Object.entries(securityHeaders({ csp, https }))) {
    response.headers.set(name, value);
  }
  return response;
}

export const config = {
  // Everything except Next.js internals and static files.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.[\\w]+$).*)'],
};
