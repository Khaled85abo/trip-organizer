import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expectForbidden, startTestServer, type TestServer } from './harness';

/**
 * Signing in with an emailed code (docs/06-architecture.md#authentication):
 * what a code opens, and how little guessing it allows. Requesting codes is
 * in signInCode.test.ts; each file has its own server, so the per-network
 * limit does not mix the two.
 */
let t: TestServer;
beforeAll(async () => {
  t = await startTestServer();
});
afterAll(async () => t?.close());

const codeFor = (email: string) => t.signInCodeFor(email);

const request = (email: string) => t.call('requestSignInCode', { email, locale: 'en' });
const signIn = (email: string, code: string) => t.call('signInWithCode', { email, code });
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

describe('signing in with a code', () => {
  it('creates the account on first sign-in, with a working session and the address', async () => {
    await request('first@example.test');
    const res = await signIn('first@example.test', codeFor('first@example.test'));
    expect(res.status).toBe(200);
    expect(res.result.sessionToken).toMatch(/^r:/);
    expect(res.result.displayName).toBeNull();
    const me = await t.api('GET', '/users/me', { session: res.result.sessionToken });
    expect(me.status).toBe(200);
    expect(me.body.objectId).toBe(res.result.userId);
    expect(me.body.email).toBe('first@example.test');
  });

  it('leaves exactly one session behind for a new account: the one it returns', async () => {
    await request('single@example.test');
    const { result } = await signIn('single@example.test', codeFor('single@example.test'));
    const sessions = await t.api(
      'GET',
      `/classes/_Session?where=${encodeURIComponent(JSON.stringify({ user: { __type: 'Pointer', className: '_User', objectId: result.userId } }))}`,
      { master: true },
    );
    expect(sessions.body.results.map((s: { sessionToken: string }) => s.sessionToken)).toEqual([
      result.sessionToken,
    ]);
  });

  it('signs in to the existing account with that address, Keycloak accounts included', async () => {
    const alice = await t.signIn('alice');
    await request('alice@example.test');
    const res = await signIn('alice@example.test', codeFor('alice@example.test'));
    expect(res.result.userId).toBe(alice.id);
    expect(res.result.displayName).toBe('Alice');
  });

  it('accepts the code with spaces, as people type it', async () => {
    await request('spaces@example.test');
    const code = codeFor('spaces@example.test');
    const res = await signIn('spaces@example.test', `${code.slice(0, 3)} ${code.slice(3)}`);
    expect(res.status).toBe(200);
  });

  it('works once', async () => {
    await request('once@example.test');
    const code = codeFor('once@example.test');
    expect((await signIn('once@example.test', code)).status).toBe(200);
    expect((await signIn('once@example.test', code)).error).toBe('CODE_INVALID');
  });

  it('only for the address it was sent to', async () => {
    await request('owner@example.test');
    await request('thief@example.test');
    expect((await signIn('thief@example.test', codeFor('owner@example.test'))).error).toBe(
      'CODE_INVALID',
    );
  });

  it('only the latest code works', async () => {
    await request('twice@example.test');
    const first = codeFor('twice@example.test');
    await request('twice@example.test');
    const second = codeFor('twice@example.test');
    if (first !== second)
      expect((await signIn('twice@example.test', first)).error).toBe('CODE_INVALID');
    expect((await signIn('twice@example.test', second)).status).toBe(200);
  });

  it('stops working after five wrong guesses, even for the right code', async () => {
    await request('guess@example.test');
    const code = codeFor('guess@example.test');
    for (let i = 0; i < 5; i++)
      expect((await signIn('guess@example.test', wrong(code))).error).toBe('CODE_INVALID');
    expect((await signIn('guess@example.test', code)).error).toBe('CODE_EXPIRED');
  });

  it('counts parallel guesses: at most five are checked', async () => {
    await request('burst@example.test');
    const code = codeFor('burst@example.test');
    const results = await Promise.all(
      Array.from({ length: 12 }, () => signIn('burst@example.test', wrong(code))),
    );
    expect(results.filter((r) => r.error === 'CODE_INVALID')).toHaveLength(5);
    expect(results.filter((r) => r.error === 'CODE_EXPIRED')).toHaveLength(7);
  });

  it('stops working after ten minutes', async () => {
    await request('late@example.test');
    const code = codeFor('late@example.test');
    const rows = await t.api('GET', '/classes/SignInCode?order=-createdAt&limit=1', {
      master: true,
    });
    await t.api('PUT', `/classes/SignInCode/${rows.body.results[0].objectId}`, {
      master: true,
      body: { expiresAt: { __type: 'Date', iso: new Date(Date.now() - 1000).toISOString() } },
    });
    expect((await signIn('late@example.test', code)).error).toBe('CODE_EXPIRED');
  });

  it('answers the same for a wrong code whether or not the address has an account', async () => {
    const res = await signIn('never-asked@example.test', '123456');
    expect(res.error).toBe('CODE_INVALID');
  });

  it('lets a new account give itself a name, and nothing more', async () => {
    await request('named@example.test');
    const { result } = await signIn('named@example.test', codeFor('named@example.test'));
    const session = result.sessionToken as string;
    const named = await t.api('PUT', `/users/${result.userId}`, {
      session,
      body: { displayName: 'Nora' },
    });
    expect(named.status).toBe(200);
    const email = await t.api('PUT', `/users/${result.userId}`, {
      session,
      body: { email: 'someone-else@example.test' },
    });
    expectForbidden(email);
  });
});
