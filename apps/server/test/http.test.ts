import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestServer, type TestServer } from './harness';

/** Request-level defences, over real HTTP (the pattern of Huge's hardening.test.js). */
let t: TestServer;
let base: string;
beforeAll(async () => {
  t = await startTestServer();
  base = t.server.serverURL.replace(/\/parse$/, '');
});
afterAll(async () => t?.close());

describe('API security headers', () => {
  it('are set on Parse responses', async () => {
    const res = await fetch(`${base}/parse/health`);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('x-powered-by')).toBeNull();
  });

  it('omit HSTS on a request that did not arrive over TLS', async () => {
    const res = await fetch(`${base}/healthz`);
    expect(res.headers.get('strict-transport-security')).toBeNull();
  });
});

describe('CORS', () => {
  it('allows the web app origin', async () => {
    const res = await fetch(`${base}/parse/health`, {
      headers: { Origin: 'http://localhost:3000' },
    });
    expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:3000');
  });

  it('does not echo an arbitrary origin back as allowed', async () => {
    const res = await fetch(`${base}/parse/health`, {
      headers: { Origin: 'https://evil.example' },
    });
    expect(res.headers.get('access-control-allow-origin')).not.toBe('https://evil.example');
    expect(res.headers.get('access-control-allow-origin')).not.toBe('*');
  });
});

describe('health', () => {
  it('reports liveness and readiness', async () => {
    expect((await fetch(`${base}/healthz`)).status).toBe(200);
    expect(await (await fetch(`${base}/readyz`)).json()).toEqual({ status: 'ready' });
  });
});
