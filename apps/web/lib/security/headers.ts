/**
 * Security headers for every page (docs/06-architecture.md#security-headers,
 * docs/08-privacy-and-security.md#web-hardening). Pure functions so the
 * policy can be tested, following Huge's hardening.test.js.
 */

export function originOf(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export interface CspInput {
  nonce: string;
  parseServerUrl: string;
  liveQueryUrl: string;
  /** Only when Keycloak sign-in is on (S61): otherwise nothing of it is in the policy. */
  keycloakIssuer: string | null;
  dev: boolean;
  /** Where signed file URLs point when files live in S3 (production). Unset: files come from Parse's origin. */
  filesOrigin?: string | null;
  /** The map's vector tiles (TileJSON), when they are not on Parse's origin. */
  mapTilesUrl?: string | null;
  /** The fonts for the map's labels. */
  mapGlyphsUrl?: string | null;
  /**
   * Whether the page was served over https. Over plain http (a laptop cluster)
   * upgrading requests would send the browser to an https that does not exist.
   * Unset: assumed in production.
   */
  https?: boolean;
  /**
   * A live screen of the guide (docs/plans/guide-live-screens.md, 3): the app
   * itself may show it in a frame, and it may connect to this origin only, so
   * nothing in it reaches the server.
   */
  liveScreen?: boolean;
}

/**
 * The guide's live screens: the only pages that may be framed, and only by
 * the app itself. The language comes first, as in every page's address.
 */
export const isLiveScreenPath = (pathname: string): boolean =>
  /^\/[a-z]{2,3}(?:-[A-Z]{2})?\/guide-screen\/[a-z0-9-]+\/[a-z0-9-]+\/?$/.test(pathname);

export function contentSecurityPolicy({
  nonce,
  parseServerUrl,
  liveQueryUrl,
  keycloakIssuer,
  dev,
  filesOrigin,
  mapTilesUrl,
  mapGlyphsUrl,
  https,
  liveScreen = false,
}: CspInput): string {
  const parse = originOf(parseServerUrl);
  const liveQuery = originOf(liveQueryUrl);
  const keycloak = originOf(keycloakIssuer);
  const files = originOf(filesOrigin);
  const tiles = originOf(mapTilesUrl);
  const glyphs = originOf(mapGlyphsUrl);
  const unique = (values: (string | null)[]) => [...new Set(values.filter(Boolean))] as string[];
  // Files are fetched for offline use as well as shown, so their origin is in both lists.
  const connect = unique([
    "'self'",
    ...(liveScreen ? [] : [parse, liveQuery, keycloak, files, tiles, glyphs]),
    ...(dev ? ['ws:'] : []),
  ]);
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // 'strict-dynamic' lets nonce'd Next.js chunks load the rest; dev needs eval for fast refresh.
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    // Motion and the theme engine set inline styles; style injection is the accepted trade-off.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': unique(["'self'", 'data:', 'blob:', parse, files]),
    // Videos on the photo wall stream from the same signed URLs as images.
    'media-src': unique(["'self'", 'blob:', parse, files]),
    'font-src': ["'self'", 'data:'],
    'connect-src': connect,
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    // The sign-in form posts to Auth.js, which redirects to Keycloak.
    'form-action': ["'self'", ...(keycloak ? [keycloak] : [])],
    'frame-ancestors': [liveScreen ? "'self'" : "'none'"],
  };
  const policy = Object.entries(directives).map(([k, v]) => `${k} ${v.join(' ')}`);
  if (!dev && https !== false) policy.push('upgrade-insecure-requests');
  return policy.join('; ');
}

export function securityHeaders({
  csp,
  https,
  liveScreen = false,
}: {
  csp: string;
  https: boolean;
  liveScreen?: boolean;
}): Record<string, string> {
  return {
    'Content-Security-Policy': csp,
    // Tokens appear in invitation and partner URLs: never leak them in Referer.
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': liveScreen ? 'SAMEORIGIN' : 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    // The camera reads badges in a roll call; nothing of it is kept or sent. The
    // microphone records a voice message, only while its author does so.
    'Permissions-Policy':
      'camera=(self), microphone=(self), payment=(), usb=(), geolocation=(self)',
    // Over plain http (local development) HSTS would pin localhost to https.
    ...(https ? { 'Strict-Transport-Security': 'max-age=63072000; includeSubDomains' } : {}),
  };
}
