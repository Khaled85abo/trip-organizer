import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, isLiveScreenPath, originOf, securityHeaders } from './headers';

const base = {
  nonce: 'abc123',
  parseServerUrl: 'https://api.trips.example/parse',
  liveQueryUrl: 'wss://api.trips.example/parse',
  keycloakIssuer: 'https://id.trips.example/realms/trip-organizer',
  dev: false,
};

describe('content security policy', () => {
  const csp = contentSecurityPolicy(base);

  it('allows scripts only with the per-request nonce', () => {
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });

  it('names Parse, LiveQuery and Keycloak in connect-src, or the app cannot run', () => {
    expect(csp).toContain(
      "connect-src 'self' https://api.trips.example wss://api.trips.example https://id.trips.example",
    );
  });

  it('upgrades requests to https only when the page came over https', () => {
    expect(contentSecurityPolicy({ ...base, dev: false })).toMatch(/upgrade-insecure-requests/);
    expect(contentSecurityPolicy({ ...base, dev: false, https: true })).toMatch(
      /upgrade-insecure-requests/,
    );
    // A laptop cluster over plain http: no upgrade to an https that does not exist.
    expect(contentSecurityPolicy({ ...base, dev: false, https: false })).not.toMatch(
      /upgrade-insecure-requests/,
    );
  });

  it('adds the file store and map tile origins only when they are elsewhere', () => {
    const withFiles = contentSecurityPolicy({
      ...base,
      filesOrigin: 'https://files.trips.example',
      mapTilesUrl: 'https://tiles.trips.example/sweden.pmtiles',
    });
    expect(withFiles).toContain(
      "img-src 'self' data: blob: https://api.trips.example https://files.trips.example",
    );
    expect(withFiles).toMatch(/connect-src [^;]*https:\/\/files\.trips\.example/);
    expect(withFiles).toMatch(/connect-src [^;]*https:\/\/tiles\.trips\.example/);
    const sameOrigin = contentSecurityPolicy({
      ...base,
      mapTilesUrl: 'https://api.trips.example/tiles/sweden.pmtiles',
    });
    // Once each in img-src, media-src (videos) and connect-src, never twice in one.
    expect(sameOrigin.match(/https:\/\/api\.trips\.example/g)).toHaveLength(3);
    expect(withFiles).toContain(
      "media-src 'self' blob: https://api.trips.example https://files.trips.example",
    );
  });

  it('lets the map fetch its tiles and label fonts, and nothing more', () => {
    const withMap = contentSecurityPolicy({
      ...base,
      mapTilesUrl: 'https://tiles.openfreemap.org/planet',
      mapGlyphsUrl: 'https://fonts.maps.example/fonts/{fontstack}/{range}.pbf',
    });
    expect(withMap).toMatch(/connect-src [^;]*https:\/\/tiles\.openfreemap\.org/);
    expect(withMap).toMatch(/connect-src [^;]*https:\/\/fonts\.maps\.example/);
    expect(withMap).not.toMatch(/img-src [^;]*openfreemap/);
    expect(csp).not.toContain('openfreemap');
  });

  it('lets the sign-in form hand over to Keycloak and nowhere else', () => {
    expect(csp).toContain("form-action 'self' https://id.trips.example");
  });

  it('forbids framing, plugins and base-tag tricks', () => {
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain('upgrade-insecure-requests');
  });

  it('lets the app itself frame the guide’s live screens, and gives them no server', () => {
    const live = contentSecurityPolicy({ ...base, liveScreen: true });
    expect(live).toContain("frame-ancestors 'self'");
    expect(live).toMatch(/connect-src 'self'(;|$)/);
    expect(securityHeaders({ csp: live, https: true, liveScreen: true })['X-Frame-Options']).toBe(
      'SAMEORIGIN',
    );
    expect(securityHeaders({ csp, https: true })['X-Frame-Options']).toBe('DENY');
  });

  it('knows a live screen by its whole address', () => {
    for (const path of ['/en/guide-screen/packing/packing', '/pt-BR/guide-screen/chat-group/x-1'])
      expect(isLiveScreenPath(path), path).toBe(true);
    for (const path of [
      '/en/guide/member/packing',
      '/en/trips/guide-screen/packing/packing',
      '/en/guide-screen',
      '/en/guide-screen/packing',
      '/en/guide-screen/packing/packing/more',
      '/guide-screen/packing/packing',
      '/en/guide-screen/../trips',
    ])
      expect(isLiveScreenPath(path), path).toBe(false);
  });

  it('relaxes only what development needs', () => {
    const dev = contentSecurityPolicy({ ...base, dev: true });
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).not.toContain('upgrade-insecure-requests');
  });

  it('leaves Keycloak out when its sign-in is off (security-review-2.md, S61)', () => {
    const csp = contentSecurityPolicy({ ...base, keycloakIssuer: null });
    expect(csp).not.toContain('id.trips.example');
    expect(csp).toContain("form-action 'self';");
  });

  it('survives an unparseable URL rather than crashing', () => {
    expect(originOf('not a url')).toBeNull();
    expect(contentSecurityPolicy({ ...base, keycloakIssuer: 'nope' })).toContain(
      "form-action 'self'",
    );
  });
});

describe('security headers', () => {
  it('never leak tokens in the Referer', () => {
    expect(securityHeaders({ csp: 'x', https: true })['Referrer-Policy']).toBe('no-referrer');
  });

  it('send HSTS only over https', () => {
    expect(securityHeaders({ csp: 'x', https: true })['Strict-Transport-Security']).toBeDefined();
    expect(
      securityHeaders({ csp: 'x', https: false })['Strict-Transport-Security'],
    ).toBeUndefined();
  });
});
