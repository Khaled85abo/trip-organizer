import { NextRequest, NextResponse } from 'next/server';
import createIntlMiddleware from 'next-intl/middleware';
import { routing } from '@/i18n/routing';
import { publicEnv } from '@/lib/env';
import { contentSecurityPolicy, isLiveScreenPath, securityHeaders } from '@/lib/security/headers';

const handleI18nRouting = createIntlMiddleware(routing);

/**
 * Runs before every page: a fresh CSP nonce per request (Next.js applies it to
 * its own scripts), the security headers, and locale routing.
 */
export default function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const https =
    request.nextUrl.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  const liveScreen = isLiveScreenPath(request.nextUrl.pathname);
  const csp = contentSecurityPolicy({
    nonce,
    parseServerUrl: publicEnv.parseServerUrl,
    liveQueryUrl: publicEnv.parseLiveQueryUrl,
    // Keycloak's origin only when its sign-in is on: the production policy
    // allowed a localhost default (docs/plans/security-review-2.md, S61).
    keycloakIssuer: process.env.AUTH_KEYCLOAK === 'on' ? publicEnv.keycloakIssuer : null,
    dev: process.env.NODE_ENV !== 'production',
    filesOrigin: publicEnv.filesOrigin,
    mapTilesUrl: publicEnv.mapTilesUrl,
    mapGlyphsUrl: publicEnv.mapGlyphsUrl,
    https,
    liveScreen,
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('content-security-policy', csp);

  const isApi = request.nextUrl.pathname.startsWith('/api/');
  const response = isApi
    ? NextResponse.next({ request: { headers: requestHeaders } })
    : handleI18nRouting(new NextRequest(request, { headers: requestHeaders }));

  for (const [name, value] of Object.entries(securityHeaders({ csp, https, liveScreen }))) {
    response.headers.set(name, value);
  }
  return response;
}

export const config = {
  matcher: [
    // Everything except Next.js internals and static files.
    '/((?!_next/static|_next/image|favicon.ico|.*\\.[\\w]+$).*)',
    // Every page, always: pages live under a locale, and their ids may contain a
    // dot (`/en/trips/x.y`), which the static-file rule above would skip,
    // serving the signed-in app without its CSP (docs/plans/security-review-2.md, S28).
    '/:locale([a-z]{2}|[a-z]{2}-[A-Z]{2})/:path*',
  ],
};
