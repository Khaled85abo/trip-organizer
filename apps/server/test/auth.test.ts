import { generateKeyPair } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CLIENT_ID, expectForbidden, startTestServer, type TestServer } from './harness';

/**
 * Keycloak → Parse login (docs/06-architecture.md#authentication-keycloak--parse).
 * Parse sessions come only from verified Keycloak access tokens.
 */
let t: TestServer;
beforeAll(async () => {
  t = await startTestServer();
});
afterAll(async () => t?.close());

const loginWith = (id: string, token: string) =>
  t.api('POST', '/users', { body: { authData: { keycloak: { id, access_token: token } } } });

describe('signing in with a Keycloak token', () => {
  it('creates the user on first sign-in and returns the same user afterwards', async () => {
    const token = await t.sign({ sub: 'kc-first' });
    const first = await loginWith('kc-first', token);
    expect(first.status).toBe(201);
    expect(first.body.sessionToken).toMatch(/^r:/);
    const again = await loginWith('kc-first', await t.sign({ sub: 'kc-first' }));
    expect(again.status).toBe(200);
    expect(again.body.objectId).toBe(first.body.objectId);
  });

  it('stores only the Keycloak id, never the access token', async () => {
    const user = await t.signIn('noToken');
    const stored = await t.api('GET', `/users/${user.id}`, { master: true });
    expect(stored.body.authData).toEqual({ keycloak: { id: user.sub } });
  });

  it('accepts a token whose audience names the client instead of azp', async () => {
    const token = await t.sign({ sub: 'kc-aud', azp: 'another-client' }, { audience: CLIENT_ID });
    expect((await loginWith('kc-aud', token)).status).toBe(201);
  });

  const rejected: [string, () => Promise<string>, string?][] = [
    [
      'a token signed by another key',
      async () => t.sign({ sub: 'kc-x' }, { key: (await generateKeyPair('RS256')).privateKey }),
    ],
    [
      'a token from another issuer',
      () => t.sign({ sub: 'kc-x' }, { issuer: 'http://evil.test/realms/trip-organizer' }),
    ],
    [
      'a token for another client',
      () => t.sign({ sub: 'kc-x', azp: 'other' }, { audience: 'other' }),
    ],
    [
      'an expired token',
      () => t.sign({ sub: 'kc-x' }, { expiresIn: Math.floor(Date.now() / 1000) - 60 }),
    ],
    ['an ID token instead of an access token', () => t.sign({ sub: 'kc-x', typ: 'ID' })],
    [
      'a token for a different subject than the claimed id',
      () => t.sign({ sub: 'kc-someone-else' }),
    ],
    ['garbage', async () => 'not-a-jwt'],
  ];
  it.each(rejected)('refuses %s', async (_label, makeToken) => {
    const res = await loginWith('kc-x', await makeToken());
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Keycloak auth is invalid for this user.');
    expect(res.body.sessionToken).toBeUndefined();
  });

  it('refuses username/password sign-up', async () => {
    const res = await t.api('POST', '/users', {
      body: { username: 'mallory', password: 'hunter2hunter2' },
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.body.sessionToken).toBeUndefined();
  });

  it('refuses a sign-up that also tries to set a password or an email', async () => {
    const token = await t.sign({ sub: 'kc-sneaky' });
    const res = await t.api('POST', '/users', {
      body: {
        authData: { keycloak: { id: 'kc-sneaky', access_token: token } },
        email: 'ceo@example.test',
      },
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it('blocks the password login and reset routes entirely', async () => {
    expectForbidden(await t.api('POST', '/login', { body: { username: 'a', password: 'b' } }));
    expectForbidden(await t.api('POST', '/requestPasswordReset', { body: { email: 'a@b.c' } }));
  });

  it('refuses anonymous users', async () => {
    const res = await t.api('POST', '/users', {
      body: { authData: { anonymous: { id: 'anon-1' } } },
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});

describe('syncProfile', () => {
  it('copies the verified email and name from Keycloak', async () => {
    const user = await t.signIn('grace');
    const me = await t.api('GET', '/users/me', { session: user.session });
    expect(me.body.email).toBe('grace@example.test');
    expect(me.body.displayName).toBe('Grace');
  });

  it("refuses another user's token, so nobody can claim someone else's email", async () => {
    const alice = await t.signIn('alice');
    const bob = await t.signIn('bob');
    const res = await t.api('POST', '/functions/syncProfile', {
      session: alice.session,
      body: { accessToken: bob.token },
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(119);
  });

  it('refuses without a session', async () => {
    const res = await t.api('POST', '/functions/syncProfile', { body: { accessToken: 'x' } });
    expect(res.status).toBe(400);
  });
});

describe('own profile', () => {
  it('lets a user change their preferences but not their identity', async () => {
    const user = await t.signIn('lin');
    const ok = await t.api('PUT', `/users/${user.id}`, {
      session: user.session,
      body: { locale: 'sv', prefs: { mode: 'dark', motion: 'reduce' } },
    });
    expect(ok.status).toBe(200);
    for (const body of [
      { email: 'boss@example.test' },
      { username: 'admin' },
      { password: 'x'.repeat(12) },
    ]) {
      const res = await t.api('PUT', `/users/${user.id}`, { session: user.session, body });
      expect(res.status, JSON.stringify(body)).toBeGreaterThanOrEqual(400);
    }
  });

  it('validates preference values', async () => {
    const user = await t.signIn('val');
    const res = await t.api('PUT', `/users/${user.id}`, {
      session: user.session,
      body: { locale: 'xx' },
    });
    expect(res.status).toBe(400);
  });

  it("hides other users' records entirely", async () => {
    const a = await t.signIn('ann');
    const b = await t.signIn('ben');
    expect((await t.api('GET', `/users/${b.id}`, { session: a.session })).status).toBe(404);
    expectForbidden(await t.api('GET', '/users', { session: a.session }));
    expect(
      (await t.api('PUT', `/users/${b.id}`, { session: a.session, body: { locale: 'sv' } })).status,
    ).toBeGreaterThanOrEqual(400);
  });

  it('revokes the session on logout', async () => {
    const user = await t.signIn('bye');
    expect((await t.api('POST', '/logout', { session: user.session })).status).toBe(200);
    expect((await t.api('GET', '/users/me', { session: user.session })).status).toBe(400);
  });
});
