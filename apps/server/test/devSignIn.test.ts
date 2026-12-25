import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CloudDeps, ParseSdk } from '../src/cloud/types';
import { isLoopback, registerDevSignIn } from '../src/cloud/users/devSignIn';
import { devSignInEnabled, loadConfig } from '../src/config';
import { startTestServer, type TestServer } from './harness';

/**
 * Development sign-in (docs/06-architecture.md#development-sign-in): any
 * address, no emailed code, only where `DEV_SIGN_IN` allows and only from
 * this machine. Tests reach the server over loopback.
 */
let on: TestServer;
beforeAll(async () => {
  on = await startTestServer({ env: { DEV_SIGN_IN: 'on' } });
});
afterAll(async () => on?.close());

const devSignIn = (t: TestServer, email: string) => t.call('devSignIn', { email });

describe('devSignIn', () => {
  it('creates the account on first use, with a working session and no email sent', async () => {
    const res = await devSignIn(on, 'New.Dev@Example.test');
    expect(res.status).toBe(200);
    expect(res.result.sessionToken).toMatch(/^r:/);
    expect(res.result.displayName).toBeNull();
    const me = await on.api('GET', '/users/me', { session: res.result.sessionToken });
    expect(me.body.objectId).toBe(res.result.userId);
    expect(me.body.email).toBe('new.dev@example.test');
    expect(() => on.signInCodeFor('new.dev@example.test')).toThrow();
  });

  it('signs in to the existing account with that address, name included', async () => {
    const alice = await on.signIn('alice');
    const res = await devSignIn(on, 'alice@example.test');
    expect(res.result.userId).toBe(alice.id);
    expect(res.result.displayName).toBe('Alice');
  });

  it('opens the same account again rather than a second one', async () => {
    const first = await devSignIn(on, 'again@example.test');
    const second = await devSignIn(on, 'again@example.test');
    expect(second.result.userId).toBe(first.result.userId);
    expect(second.result.sessionToken).not.toBe(first.result.sessionToken);
  });

  it('refuses a request a tunnel or proxy passed on, though it arrives over loopback', async () => {
    for (const header of ['X-Forwarded-For', 'Forwarded', 'CF-Connecting-IP']) {
      const res = await fetch(`${on.server.serverURL}/functions/devSignIn`, {
        method: 'POST',
        headers: {
          'X-Parse-Application-Id': on.appId,
          'Content-Type': 'application/json',
          [header]: header === 'Forwarded' ? 'for=203.0.113.7' : '203.0.113.7',
        },
        body: JSON.stringify({ email: 'tunnel@example.test' }),
      });
      const body = (await res.json()) as { code?: number; result?: unknown };
      expect(body.result, header).toBeUndefined();
      expect(body.code, header).toBe(141);
    }
  });

  it('refuses what is not an address', async () => {
    expect((await devSignIn(on, 'not an address')).status).toBe(400);
    expect((await on.call('devSignIn', { email: 'a@example.test', extra: 1 })).status).toBe(400);
  });

  it('does not exist unless DEV_SIGN_IN allows', () => {
    // Parse keeps Cloud functions per app id for the whole process, so a second
    // test server would see this file's definition: check the registration itself.
    const define = vi.fn();
    const Parse = { Cloud: { define } } as unknown as ParseSdk;
    const deps = (config: Partial<CloudDeps['config']>) =>
      ({ config, logger: { warn: vi.fn() } }) as unknown as CloudDeps;
    registerDevSignIn(Parse, deps({ NODE_ENV: 'test' }));
    registerDevSignIn(Parse, deps({ NODE_ENV: 'development', DEV_SIGN_IN: 'off' }));
    expect(define).not.toHaveBeenCalled();
    registerDevSignIn(Parse, deps({ NODE_ENV: 'development' }));
    expect(define).toHaveBeenCalledWith('devSignIn', expect.any(Function));
  });
});

describe('when development sign-in is on', () => {
  const env = (over: Record<string, string>) =>
    loadConfig({
      PARSE_MASTER_KEY: 'a-production-master-key-0123456789',
      WEB_URL: 'https://trips.example',
      ADMIN_EMAILS: 'admin@trips.example',
      ...over,
    });

  it('is on by default in development only', () => {
    expect(devSignInEnabled(env({ NODE_ENV: 'development' }))).toBe(true);
    expect(devSignInEnabled(env({ NODE_ENV: 'development', DEV_SIGN_IN: 'off' }))).toBe(false);
    expect(devSignInEnabled(env({ NODE_ENV: 'test' }))).toBe(false);
    expect(devSignInEnabled(env({ NODE_ENV: 'test', DEV_SIGN_IN: 'on' }))).toBe(true);
    expect(devSignInEnabled(env({ NODE_ENV: 'production' }))).toBe(false);
  });

  it('keeps production from starting with it', () => {
    expect(() => env({ NODE_ENV: 'production', DEV_SIGN_IN: 'on' })).toThrow(/DEV_SIGN_IN/);
  });

  it('answers loopback addresses only', () => {
    for (const ip of ['127.0.0.1', '127.1.2.3', '::1', '::ffff:127.0.0.1', '0:0:0:0:0:0:0:1'])
      expect(isLoopback(ip), ip).toBe(true);
    for (const ip of ['192.168.1.20', '10.0.0.5', '::ffff:192.168.1.20', 'fe80::1', '::', '', null])
      expect(isLoopback(ip), String(ip)).toBe(false);
  });
});
