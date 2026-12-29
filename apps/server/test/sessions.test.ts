import { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expireOldSessions } from '../src/cloud/users/sessions';
import { startTestServer, type TestServer } from './harness';

/**
 * A stolen session token no longer lasts for ever: people can end all their
 * sessions, and none lives longer than SESSION_MAX_DAYS
 * (docs/plans/security-review-2.md, S38).
 */
let t: TestServer;
let mongo: MongoClient;

beforeAll(async () => {
  t = await startTestServer();
  mongo = new MongoClient(t.databaseUri);
  await mongo.connect();
});
afterAll(async () => {
  await mongo?.close();
  await t?.close();
});

const works = async (session: string) =>
  (await t.api('GET', '/users/me', { session })).status === 200;

describe('sessions', () => {
  it('end everywhere at once', async () => {
    const phone = await t.signIn('anna');
    const laptop = await t.signIn('anna');
    const other = await t.signIn('ben');
    expect(await works(phone.session)).toBe(true);
    expect(await works(laptop.session)).toBe(true);
    const res = await t.ok<{ ended: number }>('endAllSessions', {}, laptop.session);
    expect(res.ended).toBe(2);
    expect(await works(phone.session)).toBe(false);
    expect(await works(laptop.session)).toBe(false);
    // Someone else's stay.
    expect(await works(other.session)).toBe(true);
  });

  it('end after SESSION_MAX_DAYS, however much they are used', async () => {
    const old = await t.signIn('cleo');
    const fresh = await t.signIn('cleo');
    await mongo
      .db()
      .collection('_Session')
      .updateOne(
        { _session_token: old.session },
        { $set: { _created_at: new Date(Date.now() - 31 * 24 * 3600_000) } },
      );
    expect(await expireOldSessions(t.server.parse, t.deps)).toBe(1);
    expect(await works(old.session)).toBe(false);
    expect(await works(fresh.session)).toBe(true);
  });
});
