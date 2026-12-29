import { SYNC_LEAD_MS, SYNC_REST_MS, SYNC_SECONDS } from '@trip-organizer/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  expectReason,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
} from './harness';

/** Phones in sync (docs/plans/shared-moments.md, section 6). */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let eve: TestUser;
let tripId: string;

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna, eve] = (await Promise.all(['olivia', 'anna', 'eve'].map((n) => t.signIn(n)))) as [
    TestUser,
    TestUser,
    TestUser,
  ];
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  await t.join(tripId, owner, anna);
});
afterAll(async () => {
  await t?.close();
});

const seen = (user: TestUser) => t.ok('syncMoment', { tripId }, user.session);
const rows = async (className: string) =>
  (await t.api('GET', `/classes/${className}`, { master: true })).body.results as any[];
/** Moves the moment back in time, as if it had been started earlier. */
const age = async (ms: number) => {
  const [row] = await rows('SyncMoment');
  const back = (d: { iso: string }) => ({
    __type: 'Date',
    iso: new Date(Date.parse(d.iso) - ms).toISOString(),
  });
  await t.api('PUT', `/classes/SyncMoment/${row.objectId}`, {
    master: true,
    body: { startAt: back(row.startAt), endsAt: back(row.endsAt) },
  });
};

describe('phones in sync', () => {
  it('are started by organizers, a few seconds ahead on the server’s clock', async () => {
    const start = { tripId, kind: 'toast', text: '  Cheers, Omar!  ' };
    expect((await t.call('startSyncMoment', start, anna.session)).code).toBe(119);
    expect((await t.call('startSyncMoment', { tripId, kind: 'siren' }, owner.session)).code).toBe(
      142,
    );
    expect(await seen(anna)).toEqual({ now: expect.any(String), moment: null });

    const { now, moment } = await t.ok('startSyncMoment', start, owner.session);
    expect(moment).toMatchObject({ kind: 'toast', text: 'Cheers, Omar!' });
    const lead = Date.parse(moment.startAt) - Date.parse(now);
    expect(lead).toBeGreaterThan(SYNC_LEAD_MS - 2_000);
    expect(lead).toBeLessThanOrEqual(SYNC_LEAD_MS);
    expect(Date.parse(moment.endsAt) - Date.parse(moment.startAt)).toBe(SYNC_SECONDS.toast * 1_000);
    expect((await seen(anna)).moment).toEqual(moment);
    // Nobody outside the trip learns of it, and nobody is notified.
    expect((await t.call('syncMoment', { tripId }, eve.session)).code).toBe(101);
    expect(await rows('Notification')).toEqual([]);
  });

  it('run one at a time, with a rest between two', async () => {
    const start = (kind: string) => t.call('startSyncMoment', { tripId, kind }, owner.session);
    expectReason(await start('light'), 'MOMENT_RUNNING');
    expect((await t.call('stopSyncMoment', { tripId }, anna.session)).code).toBe(119);
    await t.ok('stopSyncMoment', { tripId }, owner.session);
    expect((await seen(anna)).moment).toBeNull();
    expectReason(await start('light'), 'MOMENT_RUNNING');

    await age(SYNC_REST_MS);
    const { moment } = await t.ok('startSyncMoment', { tripId, kind: 'light' }, owner.session);
    expect(moment).toMatchObject({ kind: 'light', text: null });
    // The one row is written over.
    expect(await rows('SyncMoment')).toHaveLength(1);
  });
});
