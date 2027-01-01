import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TripWishes } from '@trip-organizer/shared';
import {
  expectForbidden,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
} from './harness';

/** Wish cards (docs/plans/playful-planning.md, section 5): how many hearts, never whose. */
let t: TestServer;
let olivia: TestUser;
let anna: TestUser;
let ben: TestUser;
let cleo: TestUser;
let tripId: string;

const wish = (kind: string, user: TestUser, on = true) =>
  t.call('saveWish', { tripId, kind, on }, user.session);
const wishes = (user: TestUser): Promise<TripWishes> =>
  t.ok('tripWishes', { tripId }, user.session);

beforeAll(async () => {
  t = await startTestServer();
  [olivia, anna, ben, cleo] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('anna'),
    t.signIn('ben'),
    t.signIn('cleo'),
  ]);
  ({ tripId } = await t.ok('createTrip', sampleTrip, olivia.session));
  await t.join(tripId, olivia, anna);
  await t.join(tripId, olivia, ben);
});
afterAll(async () => {
  await t?.close();
});

describe('wish cards', () => {
  it('count hearts, and give each member their own alone', async () => {
    expect(await wishes(anna)).toEqual({ hearts: {}, mine: [], people: 0 });
    // A quick hand: several swipes at once end up in one row.
    const quick = await Promise.all([
      wish('zoo', anna),
      wish('sauna', anna),
      wish('kayaking', anna),
      wish('zoo', anna),
    ]);
    expect(quick.every((r) => r.status === 200)).toBe(true);
    expect((await wish('zoo', ben)).status).toBe(200);

    const forAnna = await wishes(anna);
    expect(forAnna.hearts).toEqual({ zoo: 2, sauna: 1, kayaking: 1 });
    expect([...forAnna.mine].sort()).toEqual(['kayaking', 'sauna', 'zoo']);
    expect(forAnna.people).toBe(2);
    // The organizer gets the counts, no names and no ids.
    const forOlivia = await wishes(olivia);
    expect(forOlivia).toEqual({ hearts: forAnna.hearts, mine: [], people: 2 });

    await wish('sauna', anna, false);
    expect((await wishes(olivia)).hearts).toEqual({ zoo: 2, kayaking: 1 });
  });

  it('say nothing about faith or drinking, and take no made-up activity', async () => {
    for (const kind of ['placeOfWorship', 'iftar', 'wineTasting', 'afterWork', 'lunch', 'nonsense'])
      expect((await wish(kind, anna)).status).not.toBe(200);
  });

  it('are closed to every query and to outsiders', async () => {
    for (const user of [olivia, anna])
      expectForbidden(await t.api('GET', '/classes/Wish', { session: user.session }));
    expect((await wish('zoo', cleo)).status).not.toBe(200);
    expect((await t.call('tripWishes', { tripId }, cleo.session)).status).not.toBe(200);
  });

  it('leave the counts with a member who leaves', async () => {
    await t.ok('leaveTrip', { tripId }, ben.session);
    expect(await wishes(olivia)).toMatchObject({ hearts: { zoo: 1, kayaking: 1 }, people: 1 });
  });
});
