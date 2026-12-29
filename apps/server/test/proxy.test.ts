import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';
import {
  addressKey,
  devHostsOnly,
  LARGE_BODY_LIMITS,
  PARSE_BODY_LIMIT_BYTES,
} from '../src/http/parseGuards';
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

  it('refuses the master key in every form Parse takes it (security-review-2.md, S27)', async () => {
    const url = `${t.server.serverURL}/classes/Organizer`;
    const basic = `Basic ${Buffer.from(`${t.appId}:${t.masterKey}`).toString('base64')}`;
    const viaBasic = (headers: Record<string, string>) =>
      fetch(url, { headers: { Authorization: basic, ...headers } });
    expect((await viaBasic({ 'X-Forwarded-For': '203.0.113.31' })).status).toBe(403);
    expect((await viaBasic({})).status).toBe(200);

    // The JS SDK's form: keys in a text/plain body, no headers.
    const viaBody = (headers: Record<string, string>) =>
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain', ...headers },
        body: JSON.stringify({ _method: 'GET', _ApplicationId: t.appId, _MasterKey: t.masterKey }),
      });
    expect((await viaBody({ 'X-Forwarded-For': '203.0.113.32' })).status).toBe(403);
    expect((await viaBody({})).status).toBe(200);

    // And as a form.
    const viaForm = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Forwarded-For': '203.0.113.33',
      },
      body: new URLSearchParams({
        _method: 'GET',
        _ApplicationId: t.appId,
        _MasterKey: t.masterKey,
      }),
    });
    expect(viaForm.status).toBe(403);
  });

  it('still takes the JS SDK’s ordinary body form from visitors', async () => {
    const res = await fetch(`${t.server.serverURL}/functions/requestSignInCode`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', 'X-Forwarded-For': '203.0.113.34' },
      body: JSON.stringify({ _ApplicationId: t.appId, email: 'sdk@example.test' }),
    });
    expect(res.status).toBe(200);
  });
});

describe('request bodies (security-review-2.md, S24)', () => {
  let t: TestServer;
  beforeAll(async () => {
    t = await startTestServer({ env: { TRUST_PROXY: 'loopback' } });
  });
  afterAll(async () => t?.close());

  const post = (body: string, headers: Record<string, string> = {}) =>
    fetch(`${t.server.serverURL}/functions/requestSignInCode`, {
      method: 'POST',
      headers: {
        'X-Parse-Application-Id': t.appId,
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.40',
        ...headers,
      },
      body,
    });

  it('refuses a body over the limit before reading it', async () => {
    const big = `[${'{},'.repeat(PARSE_BODY_LIMIT_BYTES / 3)}{}]`;
    const res = await post(big);
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ code: 130, error: 'Request too large.' });
  });

  it('stops a body without a declared length at the limit too', async () => {
    const chunk = new TextEncoder().encode('{}'.padEnd(64 * 1024, ' '));
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent++ > PARSE_BODY_LIMIT_BYTES / chunk.length + 2) controller.close();
        else controller.enqueue(chunk);
      },
    });
    const res = await fetch(`${t.server.serverURL}/functions/requestSignInCode`, {
      method: 'POST',
      headers: {
        'X-Parse-Application-Id': t.appId,
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.41',
      },
      body: stream,
      duplex: 'half',
    } as RequestInit);
    expect(res.status).toBe(413);
  });

  it('answers broken JSON as Parse would', async () => {
    const res = await post('{"email":');
    expect(res.status).toBe(400);
    expect(((await res.json()) as { code: number }).code).toBe(107);
  });

  it('reads only a few large bodies from one visitor at once', async () => {
    const { port } = t.server;
    // Large bodies that never finish arriving hold their place.
    const hold = (address: string) => {
      const req = http.request({
        host: '127.0.0.1',
        port,
        method: 'POST',
        path: '/parse/functions/requestSignInCode',
        headers: {
          'X-Parse-Application-Id': t.appId,
          'Content-Type': 'application/json',
          'Content-Length': String(64 * 1024),
          'X-Forwarded-For': address,
        },
      });
      req.on('error', () => undefined);
      req.write('{"email":"');
      return req;
    };
    const held = Array.from({ length: LARGE_BODY_LIMITS.perAddress }, () => hold('203.0.113.50'));
    await new Promise((resolve) => setTimeout(resolve, 200));
    const large = `{"email":"x@example.test","pad":"${'x'.repeat(32 * 1024)}"}`;
    const refused = await post(large, { 'X-Forwarded-For': '203.0.113.50' });
    expect(refused.status).toBe(429);
    // Someone else is not affected, and small requests never wait.
    expect((await post(large, { 'X-Forwarded-For': '203.0.113.51' })).status).not.toBe(429);
    expect(
      (await post('{"email":"y@example.test"}', { 'X-Forwarded-For': '203.0.113.50' })).status,
    ).toBe(200);
    // Once the held requests go away, their places are free again.
    for (const req of held) req.destroy();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect((await post(large, { 'X-Forwarded-For': '203.0.113.50' })).status).not.toBe(429);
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

describe('limits per network (security-review-2.md, S39)', () => {
  it('count an IPv6 address by its /64', () => {
    expect(addressKey('203.0.113.7')).toBe('203.0.113.7');
    expect(addressKey('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(addressKey('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::/64');
    expect(addressKey('2001:db8:1:2:ffff:ffff:ffff:ffff')).toBe('2001:db8:1:2::/64');
    expect(addressKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(addressKey('2001:db8:1:3::1')).not.toBe(addressKey('2001:db8:1:2::1'));
  });

  let t: TestServer;
  beforeAll(async () => {
    t = await startTestServer({
      env: { TRUST_PROXY: 'loopback', SIGN_IN_CODES_TOTAL_PER_HOUR: '25' },
    });
  });
  afterAll(async () => t?.close());

  it('give one budget to all the addresses of a /64', async () => {
    for (let i = 0; i < 20; i++) {
      const res = await ask(t, `six${i}@example.test`, `2001:db8:5:5::${(i + 1).toString(16)}`);
      expect(res.status).toBe(200);
    }
    // Another address in the same /64: the same network, already spent.
    const same = await ask(t, 'six-more@example.test', '2001:db8:5:5:ffff::1');
    expect(same.status).toBe(429);
    // Another /64 is not.
    expect((await ask(t, 'other@example.test', '2001:db8:5:6::1')).status).toBe(200);
  });

  it('send at most so many codes an hour from the whole installation', async () => {
    // 21 codes went out above; the budget is 25.
    for (let i = 0; i < 4; i++) {
      expect((await ask(t, `total${i}@example.test`, `198.51.100.${i + 1}`)).status).toBe(200);
    }
    const over = await ask(t, 'over@example.test', '198.51.100.50');
    expect(over.status).toBe(400);
    expect(over.body.code).toBe(142);
  });
});

describe('development hosts (security-review-2.md, S57)', () => {
  const answer = (host: string, allowed: string[] = []) => {
    let status = 200;
    const res = { status: (s: number) => ((status = s), { json: () => undefined }) };
    let passed = false;
    devHostsOnly(allowed)({ headers: { host } } as never, res as never, () => (passed = true));
    return passed ? 200 : status;
  };

  it('answers localhost, IP addresses and listed names only', () => {
    for (const host of [
      'localhost:1337',
      'app.localhost',
      '127.0.0.1:1337',
      '192.168.1.20',
      '[::1]:1337',
    ])
      expect(answer(host), host).toBe(200);
    expect(answer('my-tunnel.example:443', ['my-tunnel.example'])).toBe(200);
    // A page that rebound its own name to this machine.
    expect(answer('attacker.example:1337')).toBe(403);
    expect(answer('')).toBe(403);
  });
});
