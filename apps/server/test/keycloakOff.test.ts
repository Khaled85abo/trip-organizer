import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { keycloakEnabled, loadConfig } from '../src/config';
import { startTestServer, type TestServer } from './harness';

/**
 * Keycloak sign-in is off unless AUTH_KEYCLOAK says otherwise, as in the web
 * app: members sign in with emailed codes (docs/plans/security-review.md, S16).
 */
describe('AUTH_KEYCLOAK', () => {
  it('is off unless asked for, except in development', () => {
    const enabled = (env: Record<string, string>) => keycloakEnabled(loadConfig(env));
    expect(enabled({ NODE_ENV: 'test' })).toBe(false);
    expect(enabled({ NODE_ENV: 'test', AUTH_KEYCLOAK: 'on' })).toBe(true);
    expect(enabled({ NODE_ENV: 'development' })).toBe(true);
    expect(enabled({ NODE_ENV: 'development', AUTH_KEYCLOAK: 'off' })).toBe(false);
  });
});

describe('with Keycloak sign-in off', () => {
  let t: TestServer;
  beforeAll(async () => {
    t = await startTestServer({ env: { AUTH_KEYCLOAK: 'off' } });
  });
  afterAll(async () => t?.close());

  it('signs nobody in with a Keycloak token, valid or not', async () => {
    const token = await t.sign({
      sub: 'kc-nina',
      email: 'nina@example.test',
      email_verified: true,
    });
    const res = await t.api('POST', '/users', {
      body: { authData: { keycloak: { id: 'kc-nina', access_token: token } } },
    });
    expect(res.body?.sessionToken).toBeUndefined();
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it('still signs members in with an emailed code', async () => {
    await t.ok('requestSignInCode', { email: 'nina@example.test' });
    const signedIn = await t.ok('signInWithCode', {
      email: 'nina@example.test',
      code: t.signInCodeFor('nina@example.test'),
    });
    expect(signedIn.sessionToken).toMatch(/^r:/);
  });
});
