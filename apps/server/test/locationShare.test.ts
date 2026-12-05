import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sampleTrip, startTestServer, where, type TestServer, type TestUser } from './harness';

/** Sharing a location with guides, everyone or chosen members (docs/04-features.md#sharing-a-location). */
let t: TestServer;
let owner: TestUser;
let guide: TestUser;
let anna: TestUser;
let mika: TestUser;
let sara: TestUser;
let tripId: string;
let mikaRow: string;

const here = { lat: 59.3247, lng: 18.0749, accuracy: 12 };
const canRead = async (user: TestUser, shareId: string) =>
  (await t.api('GET', `/classes/LocationShare/${shareId}`, { session: user.session })).status ===
  200;
/** Refused as not allowed (Parse answers 400 with code 119 or 101). */
const refused = (res: { status: number; code?: number }) => {
  expect(res.status).toBe(400);
  expect([101, 119]).toContain(res.code);
};
const share = (audience: Record<string, unknown>, minutes = 60) =>
  t.ok('shareLocation', { tripId, audience, minutes, location: here }, anna.session);

beforeAll(async () => {
  t = await startTestServer();
  [owner, guide, anna, mika, sara] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('gustav'),
    t.signIn('anna'),
    t.signIn('mika'),
    t.signIn('sara'),
  ]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  await t.join(tripId, owner, guide, 'helper');
  await t.join(tripId, owner, anna);
  mikaRow = await t.join(tripId, owner, mika);
  await t.join(tripId, owner, sara);
});
afterAll(async () => t?.close());

describe('LocationShare', () => {
  it('with the guides: organizers and group guides see it, other members do not', async () => {
    const { shareId } = await share({ guides: true, everyone: false, members: [] });
    expect(await canRead(anna, shareId)).toBe(true);
    expect(await canRead(owner, shareId)).toBe(true);
    expect(await canRead(guide, shareId)).toBe(true);
    expect(await canRead(mika, shareId)).toBe(false);
    expect(await canRead(sara, shareId)).toBe(false);
  });

  it('with chosen members: only they see it, and they are told once', async () => {
    const { shareId } = await share({ guides: false, everyone: false, members: [mikaRow] });
    expect(await canRead(mika, shareId)).toBe(true);
    expect(await canRead(sara, shareId)).toBe(false);
    expect(await canRead(guide, shareId)).toBe(false);
    // One share per member: the earlier one was replaced.
    const all = await t.api('GET', `/classes/LocationShare`, { session: anna.session });
    expect(all.body.results).toHaveLength(1);

    await share({ guides: false, everyone: false, members: [mikaRow] }, 30);
    const told = await t.api('GET', `/classes/Notification${where({ kind: 'location_shared' })}`, {
      session: mika.session,
    });
    expect(told.body.results).toHaveLength(1);
    expect(told.body.results[0].payload).toMatchObject({ name: 'Anna', shareId });
  });

  it('with everyone on the trip', async () => {
    const { shareId } = await share({ guides: false, everyone: true, members: [] });
    expect(await canRead(sara, shareId)).toBe(true);
    expect(await canRead(mika, shareId)).toBe(true);
  });

  it('refuses nobody, and members of other trips', async () => {
    const none = await t.call(
      'shareLocation',
      {
        tripId,
        audience: { guides: false, everyone: false, members: [] },
        minutes: 60,
        location: here,
      },
      anna.session,
    );
    expect(none.status).toBe(400);
    const other = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
    const outsider = await t.join(other, owner, sara);
    refused(
      await t.call(
        'shareLocation',
        {
          tripId,
          audience: { guides: false, everyone: false, members: [outsider] },
          minutes: 60,
          location: here,
        },
        anna.session,
      ),
    );
  });

  it('moves only for its member, at most every 15 seconds, and ends by deleting it', async () => {
    const { shareId } = await share({ guides: true, everyone: false, members: [] });
    const moved = await t.ok(
      'updateLocationShare',
      { shareId, location: { lat: 59.33, lng: 18.08 } },
      anna.session,
    );
    expect(moved.stored).toBe(false);
    refused(await t.call('updateLocationShare', { shareId, location: here }, owner.session));
    refused(await t.call('endLocationShare', { shareId }, owner.session));
    await t.ok('endLocationShare', { shareId }, anna.session);
    expect(await canRead(anna, shareId)).toBe(false);
  });
});
