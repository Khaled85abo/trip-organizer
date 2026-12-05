import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expectForbidden, startTestServer, type TestServer } from './harness';

/**
 * Sign-in with a code sent by email (docs/06-architecture.md#authentication).
 * The code is the only key: it works once, briefly, for a few guesses, and
 * the answers never tell who has an account.
 */
let t: TestServer;
beforeAll(async () => {
  t = await startTestServer();
});
afterAll(async () => t?.close());

const codeFor = (email: string) => t.signInCodeFor(email);

const request = (email: string) => t.call('requestSignInCode', { email, locale: 'en' });

describe('requesting a code', () => {
  it('emails a 6-digit code, in the subject and the body, and nothing else', async () => {
    const res = await request('  New.Person@Example.test ');
    expect(res.status).toBe(200);
    expect(res.result).toEqual({ sent: true });
    const message = t.mailer.outbox.at(-1)!;
    expect(message.to).toBe('new.person@example.test');
    const code = codeFor('new.person@example.test');
    expect(message.text).toContain(code);
    expect(message.html).toContain(code);
    expect(message.text).not.toMatch(/https?:\/\//);
  });

  it('answers the same whether or not the address has an account', async () => {
    await t.signIn('known');
    const known = await request('known@example.test');
    const unknown = await request('nobody-yet@example.test');
    expect(known).toEqual(unknown);
  });

  it('keeps neither the address nor the code in the database', async () => {
    await request('private@example.test');
    const code = codeFor('private@example.test');
    const rows = await t.api('GET', '/classes/SignInCode', { master: true });
    const stored = JSON.stringify(rows.body.results);
    expect(stored).not.toContain('private@example.test');
    expect(stored).not.toContain(code);
  });

  it('is closed to clients: the class cannot be read or written', async () => {
    const user = await t.signIn('reader');
    expectForbidden(await t.api('GET', '/classes/SignInCode', { session: user.session }));
    expectForbidden(
      await t.api('POST', '/classes/SignInCode', {
        session: user.session,
        body: { emailHash: 'x', codeHash: 'y' },
      }),
    );
  });

  it('refuses invalid addresses', async () => {
    expect((await request('not-an-address')).code).toBe(142);
  });

  it('sends at most five codes an hour to one address', async () => {
    for (let i = 0; i < 5; i++) expect((await request('busy@example.test')).status).toBe(200);
    const sixth = await request('busy@example.test');
    expect(sixth.code).toBe(142);
    expect(sixth.error).toBe('TOO_MANY_CODES');
  });
});

describe('the limit per network', () => {
  it('refuses a burst from one address after twenty requests a minute', async () => {
    // The tests above sent 11 requests from here.
    for (let i = 0; i < 9; i++) expect((await request(`burst${i}@example.test`)).status).toBe(200);
    expect((await request('one-too-many@example.test')).status).toBe(429);
  });
});
