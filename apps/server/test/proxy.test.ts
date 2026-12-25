import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';
import { startTestServer, type TestServer } from './harness';

/**
 * Behind the ingress, the server must see each visitor's own address: per-address
 * rate limits, audit IP hashes and `masterKeyIps` depend on it
 * (docs/plans/security-review.md, S3 and S6).
 */
const ask = (t: TestServer, email: string, forwardedFor?: string) =>
  fetch(`${t.server.serverURL}/functions/requestSignInCode`, {
    method: 'POST',
    headers: {
      'X-Parse-Application-Id': t.appId,
      'Content-Type': 'application/json',
      ...(forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {}),
    },
    body: JSON.stringify({ email }),
  }).then(async (res) => ({ status: res.status, body: (await res.json()) as { code?: number } }));

/** Spends one address's budget for codes (20 a minute), then asks once more. */
async function exhaust(t: TestServer, forwardedFor: string) {
  for (let i = 0; i < 20; i++) {
    const res = await ask(t, `visitor${i}@example.test`, forwardedFor);
    expect(res.status).toBe(200);
  }
  return ask(t, 'one-more@example.test', forwardedFor);
}

describe('TRUST_PROXY', () => {
  it('reads a hop count, a list, or nothing', () => {
    const parse = (v?: string) =>
      loadConfig({ NODE_ENV: 'test', ...(v === undefined ? {} : { TRUST_PROXY: v }) }).TRUST_PROXY;
    expect(parse()).toBe(false);
    expect(parse('1')).toBe(1);
    expect(parse('loopback, uniquelocal')).toEqual(['loopback', 'uniquelocal']);
  });
});

describe('behind a trusted proxy', () => {
  let t: TestServer;
  beforeAll(async () => {
    // The test client is on loopback: it plays the ingress.
    t = await startTestServer({ env: { TRUST_PROXY: 'loopback' } });
  });
  afterAll(async () => t?.close());

  it('counts each visitor’s requests on their own', async () => {
    const limited = await exhaust(t, '203.0.113.10');
    expect(limited.body.code).toBe(100);
    // Someone else behind the same ingress is not affected.
    expect((await ask(t, 'someone-else@example.test', '203.0.113.20')).status).toBe(200);
  });

  it('refuses the master key on anything that came through a proxy', async () => {
    const read = (headers: Record<string, string>) =>
      fetch(`${t.server.serverURL}/classes/Trip`, {
        headers: {
          'X-Parse-Application-Id': t.appId,
          'X-Parse-Master-Key': t.masterKey,
          ...headers,
        },
      });
    expect((await read({ 'X-Forwarded-For': '203.0.113.30' })).status).toBe(403);
    expect((await read({ Forwarded: 'for=203.0.113.30' })).status).toBe(403);
    // The worker calls directly.
    expect((await read({})).status).toBe(200);
  });
});

describe('without a trusted proxy', () => {
  let t: TestServer;
  beforeAll(async () => {
    t = await startTestServer();
  });
  afterAll(async () => t?.close());

  it('ignores a forwarded address the caller made up', async () => {
    await exhaust(t, '203.0.113.10');
    const res = await ask(t, 'someone-else@example.test', '203.0.113.20');
    expect(res.body.code).toBe(100);
  });
});
