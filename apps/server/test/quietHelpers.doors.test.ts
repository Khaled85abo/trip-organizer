import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { utcToZonedDate, type TripDoorView } from '@trip-organizer/shared';
import { sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/** The trip's advent calendar (docs/plans/quiet-helpers.md, section 7). */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let bo: TestUser;
let outsider: TestUser;
let tripId: string;

/** A date some days from today, counted in days, so a clock change does not matter. */
const day = (fromNow: number) => {
  const today = Date.parse(`${utcToZonedDate(new Date(), sampleTrip.timeZone)}T12:00:00Z`);
  return new Date(today + fromNow * 86_400_000).toISOString().slice(0, 10);
};
const doors = async (user: TestUser, edit?: boolean): Promise<TripDoorView[]> =>
  (await t.ok('tripDoors', { tripId, ...(edit ? { edit } : {}) }, user.session)).doors;
const memberId = async (user: TestUser) =>
  (await new t.server.parse.Query('TripMember')
    .equalTo('trip', t.server.parse.Object.extend('Trip').createWithoutData(tripId))
    .equalTo('user', t.server.parse.User.createWithoutData(user.id))
    .first({ useMasterKey: true }))!.id;
const setDoors = async (count: number) => {
  const trip = await new t.server.parse.Query('Trip').get(tripId, { useMasterKey: true });
  await t.ok(
    'updateTrip',
    { tripId, settings: { ...trip.get('settings'), doors: count } },
    owner.session,
  );
};

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna, bo, outsider] = (await Promise.all(
    ['olivia', 'anna', 'bo', 'oscar'].map((n) => t.signIn(n)),
  )) as [TestUser, TestUser, TestUser, TestUser];
  tripId = (
    await t.ok('createTrip', { ...sampleTrip, startDate: day(5), endDate: day(8) }, owner.session)
  ).tripId;
  await t.join(tripId, owner, anna);
  await t.join(tripId, owner, bo);
});
afterAll(async () => {
  await t?.close();
});

describe('the advent calendar', () => {
  it('sends a member no door whose day has not come', async () => {
    await setDoors(7);
    for (const daysLeft of [7, 5, 4, 0])
      await t.ok(
        'saveTripDoor',
        { tripId, daysLeft, content: { kind: 'note', text: `Door ${daysLeft}` } },
        owner.session,
      );
    expect((await doors(anna)).map((d) => d.text)).toEqual(['Door 7', 'Door 5']);
    expect((await doors(owner)).map((d) => d.daysLeft)).toEqual([7, 5]);
    expect((await doors(owner, true)).map((d) => d.daysLeft)).toEqual([7, 5, 4, 0]);

    // No way around it: not by asking for all, nor by reading the class.
    expect((await t.call('tripDoors', { tripId, edit: true }, anna.session)).code).toBe(119);
    expect((await t.call('tripDoors', { tripId }, outsider.session)).code).toBe(101);
    for (const user of [anna, owner]) {
      const direct = await t.api('GET', '/classes/TripDoor', { session: user.session });
      expect(direct.body.results ?? []).toEqual([]);
    }
  });

  it('is filled by organizers, one content a door, and emptied again', async () => {
    const content = { kind: 'note', text: 'Hello' };
    expect(
      (await t.call('saveTripDoor', { tripId, daysLeft: 6, content }, anna.session)).code,
    ).toBe(119);
    // Two organizers' screens at once leave one door.
    await Promise.all(
      ['One', 'Two'].map((text) =>
        t.ok(
          'saveTripDoor',
          { tripId, daysLeft: 6, content: { kind: 'note', text } },
          owner.session,
        ),
      ),
    );
    expect((await doors(anna)).filter((d) => d.daysLeft === 6)).toHaveLength(1);
    await t.ok('saveTripDoor', { tripId, daysLeft: 6, content: null }, owner.session);
    await t.ok('saveTripDoor', { tripId, daysLeft: 6, content: null }, owner.session);
    expect((await doors(anna)).map((d) => d.daysLeft)).toEqual([7, 5]);
  });

  it('shows a face of this trip only, and lets it go with the person', async () => {
    const boId = await memberId(bo);
    await t.ok(
      'saveTripDoor',
      { tripId, daysLeft: 5, content: { kind: 'member', memberId: boId, text: 'Ask about bees' } },
      owner.session,
    );
    const [, door] = await doors(anna);
    expect(door).toMatchObject({ daysLeft: 5, kind: 'member', text: 'Ask about bees' });
    expect(door!.member?.id).toBe(boId);
    expect(door!.member?.name).toBeTruthy();

    const other = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
    const refused = await t.call(
      'saveTripDoor',
      { tripId: other, daysLeft: 3, content: { kind: 'member', memberId: boId } },
      owner.session,
    );
    expect(refused.code).toBe(101);

    await t.ok('removeMember', { tripId, memberId: boId }, owner.session);
    expect((await doors(anna)).map((d) => d.daysLeft)).toEqual([7]);
  });

  it('is off until it is turned on, and before its first day', async () => {
    await setDoors(0);
    expect(await doors(anna)).toEqual([]);
    await setDoors(7);
    await t.ok('updateTrip', { tripId, startDate: day(9), endDate: day(12) }, owner.session);
    expect(await doors(anna)).toEqual([]);
  });
});
