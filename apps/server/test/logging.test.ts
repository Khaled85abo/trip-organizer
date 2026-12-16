import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../src/config';
import { createLogger } from '../src/logger';
import { buildParseOptions } from '../src/parseOptions';
import { startTestServer, type TestServer } from './harness';

/**
 * Logs never hold what a caller sent: sign-in codes, link tokens, PINs or
 * health data (docs/plans/security-review.md, S2).
 */
describe('Parse’s own call logging', () => {
  it('is off for every line that prints inputs or results', async () => {
    const options = await buildParseOptions({
      config: loadConfig({
        NODE_ENV: 'production',
        PARSE_MASTER_KEY: 'x'.repeat(32),
        WEB_URL: 'https://trips.example.org',
        ADMIN_EMAILS: 'admin@example.org',
      }),
      serverURL: 'http://localhost:1337/parse',
      verify: () => Promise.reject(new Error('unused')),
      logger: createLogger('silent'),
      mailer: { send: async () => undefined },
      files: {} as never,
      fetch: globalThis.fetch,
    });
    expect(options.logLevels).toEqual({
      cloudFunctionError: 'silent',
      cloudFunctionSuccess: 'silent',
      triggerBeforeError: 'silent',
      triggerBeforeSuccess: 'silent',
      triggerAfter: 'silent',
    });
  });
});

describe('failed calls', () => {
  let t: TestServer;
  beforeAll(async () => {
    t = await startTestServer();
  });
  afterAll(async () => t?.close());

  it('are logged with the function and the error, never the inputs', async () => {
    const info = vi.spyOn(t.server.logger, 'info');
    const warn = vi.spyOn(t.server.logger, 'warn');

    await t.ok('requestSignInCode', { email: 'lena@example.test' });
    const code = t.signInCodeFor('lena@example.test');
    const wrong = code === '000000' ? '111111' : '000000';
    const token = 'A'.repeat(43);
    await t.call('signInWithCode', { email: 'lena@example.test', code: wrong });
    await t.call('partnerView', { token, pin: '4821' });
    const anna = await t.signIn('anna');
    await t.call(
      'saveTravelProfile',
      { allergies: [{ code: 'zz-secret-allergen', severity: 'severe' }] },
      anna.session,
    );

    const logged = JSON.stringify([...info.mock.calls, ...warn.mock.calls]);
    for (const secret of [wrong, token, '4821', 'zz-secret-allergen', 'lena@example.test'])
      expect(logged).not.toContain(secret);
    const failures = [...info.mock.calls, ...warn.mock.calls]
      .filter(([, msg]) => msg === 'Cloud function failed')
      .map(([fields]) => (fields as { fn: string }).fn);
    expect(failures).toEqual(['signInWithCode', 'partnerView', 'saveTravelProfile']);
  });
});
