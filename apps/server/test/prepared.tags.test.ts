import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  TAG_HASH_LENGTH,
  tagTokenOf,
  type RollCallState,
  type RollCallView,
  type TripTag,
  type TripTags,
} from '@trip-organizer/shared';
import {
  expectReason,
  lunch,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
} from './harness';

/** Badges, wristbands, tags and the roll call (docs/plans/well-prepared.md, section 6). */
let t: TestServer;
let owner: TestUser;
let helper: TestUser;
let anna: TestUser;
let ben: TestUser;
let tripId: string;
let lunchId: string;
const ids: Record<string, string> = {};

const FORBIDDEN = 119;
const phone = '+46 70 123 45 67';
const tags = async () => (await t.ok('tripTags', { tripId }, owner.session)) as TripTags;
const make = (kind: string, memberIds: string[], session = owner.session) =>
  t.call('makeTags', { tripId, kind, memberIds }, session);
const call = async (session = owner.session) =>
  (await t.ok('rollCall', { tripId }, session)) as RollCallView;
const missing = (state: RollCallState | null) =>
  state!.expected.filter((p) => !p.at).map((p) => p.memberId);
const tick = (rollCallId: string, memberId: string, extra: object = {}, session = helper.session) =>
  t.call(
    'rollCallTick',
    { rollCallId, memberId, here: true, at: new Date().toISOString(), ...extra },
    session,
  );
const all = (user: { session: string }) => user.session;

beforeAll(async () => {
  t = await startTestServer();
  [owner, helper, anna, ben] = (await Promise.all(
    ['olivia', 'hedda', 'anna', 'ben'].map((n) => t.signIn(n)),
  )) as [TestUser, TestUser, TestUser, TestUser];
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  for (const user of [helper, anna, ben]) await t.join(tripId, owner, user);
  const rows = await new t.server.parse.Query('TripMember')
    .equalTo('trip', t.server.parse.Object.extend('Trip').createWithoutData(tripId))
    .include('user')
    .find({ useMasterKey: true });
  for (const row of rows)
    for (const [name, user] of Object.entries({ owner, helper, anna, ben }))
      if (row.get('user').id === user.id) ids[name] = row.id!;
  await t.ok('setMemberRole', { tripId, memberId: ids.helper, role: 'helper' }, owner.session);
  lunchId = (await t.ok('saveActivity', lunch(tripId), owner.session)).activityId;
});
afterAll(async () => {
  await t?.close();
});

describe('tags', () => {
  it('are made by organizers, once there is somebody to call', async () => {
    expectReason(await make('badge', [ids.anna!]), 'TAG_PHONE_NEEDED');
    expect((await t.call('saveTagPhone', { tripId, phone: 'call me' }, owner.session)).code).toBe(
      142,
    );
    await t.ok('saveTagPhone', { tripId, phone }, owner.session);
    for (const user of [helper, anna])
      expect((await make('badge', [ids.anna!], user.session)).code).toBe(FORBIDDEN);
    expect((await t.call('tripTags', { tripId }, helper.session)).code).toBe(FORBIDDEN);

    const first = (await make('wristband', [ids.anna!, ids.ben!])).result.tags as TripTag[];
    expect(first).toHaveLength(2);
    // The same print again: the same codes, and new ones only for who has none.
    const again = (await make('wristband', [ids.anna!, ids.ben!, ids.helper!, ids.anna!])).result
      .tags as TripTag[];
    expect(again).toHaveLength(3);
    for (const tag of first) expect(again.map((a) => a.token)).toContain(tag.token);
    // A member of another trip gets none.
    expect((await make('badge', ['aaaaaaaaaa'])).result.tags).toEqual([]);
  });

  it('tell a stranger whom to call, and nothing else', async () => {
    const worn = (await tags()).tags.find((x) => x.memberId === ids.anna)!;
    expect(await t.ok('foundTag', { token: worn.token })).toEqual({ worn: true, phone });
    const bag = (await make('luggage', [ids.anna!])).result.tags[0] as TripTag;
    expect(await t.ok('foundTag', { token: bag.token })).toEqual({ worn: false, phone });
    // A changed number counts at once: the paper holds only the code.
    await t.ok('saveTagPhone', { tripId, phone: '+46 8 111' }, owner.session);
    expect((await t.ok('foundTag', { token: bag.token })).phone).toBe('+46 8 111');
    expectReason(await t.call('foundTag', { token: 'A'.repeat(22) }), 'LINK_INVALID');
    expect((await t.call('foundTag', { token: 'short' })).code).toBe(142);
  });

  it('stop one by one when lost, and all of them a week after the trip', async () => {
    const lost = (await tags()).tags.find((x) => x.kind === 'wristband' && x.memberId === ids.ben)!;
    expect((await t.call('endTag', { tagId: lost.id }, helper.session)).code).toBe(FORBIDDEN);
    await t.ok('endTag', { tagId: lost.id }, owner.session);
    expectReason(await t.call('foundTag', { token: lost.token }), 'LINK_INVALID');
    const fresh = (await make('wristband', [ids.ben!])).result.tags[0] as TripTag;
    expect(fresh.token).not.toBe(lost.token);

    const trip = await new t.server.parse.Query('Trip').get(tripId, { useMasterKey: true });
    const end = trip.get('endDate') as Date;
    const move = (days: number) =>
      trip.save({ endDate: new Date(Date.now() - days * 86_400_000) }, { useMasterKey: true });
    await move(7);
    expect((await t.ok('foundTag', { token: fresh.token })).worn).toBe(true);
    await move(9);
    expectReason(await t.call('foundTag', { token: fresh.token }), 'LINK_INVALID');
    await trip.save({ endDate: end }, { useMasterKey: true });
  });

  it('are read from an address with or without a language', () => {
    const token = 'abcdefghijklmnopqrstuv';
    for (const text of [token, `https://x.test/t/${token}`, `https://x.test/ar/t/${token}/`])
      expect(tagTokenOf(text)).toBe(token);
    for (const text of ['https://x.test/invite/abc', `${token}w`, '', `https://x.test/${token}`])
      expect(tagTokenOf(text)).toBeNull();
  });
});

describe('roll call', () => {
  let rollCallId = '';

  it('is for organizers and group guides, one at a time', async () => {
    expect((await t.call('startRollCall', { tripId }, anna.session)).code).toBe(FORBIDDEN);
    expect((await t.call('rollCall', { tripId }, anna.session)).code).toBe(FORBIDDEN);
    const started = await Promise.all(
      [owner, helper].map((u) => t.ok('startRollCall', { tripId }, all(u))),
    );
    // Both count in the same one.
    expect(started[0].rollCallId).toBe(started[1].rollCallId);
    rollCallId = started[0].rollCallId;
    const { current, codes } = await call(helper.session);
    expect(current!.expected).toHaveLength(4);
    // Whoever started is there already.
    expect(missing(current)).toHaveLength(3);
    // The codes of what people wear, as hashes; a luggage tag is not among them.
    const { tags: made } = await tags();
    const hash = (token: string) =>
      createHash('sha256').update(token).digest('hex').slice(0, TAG_HASH_LENGTH);
    const worn = made.filter((x) => x.kind !== 'luggage');
    expect(codes).toEqual(Object.fromEntries(worn.map((x) => [hash(x.token), x.memberId])));
    expect(JSON.stringify(codes)).not.toContain(worn[0]!.token);
  });

  it('takes ticks from several helpers at once, and takes them back', async () => {
    await Promise.all([
      tick(rollCallId, ids.anna!),
      tick(rollCallId, ids.ben!, {}, owner.session),
      tick(rollCallId, ids.helper!),
      tick(rollCallId, ids.owner!),
    ]);
    const state = (await call()).current!;
    expect(missing(state)).toEqual([]);
    expect(state.expected.find((p) => p.memberId === ids.ben)!.by).toBe('Olivia');
    await tick(rollCallId, ids.ben!, { here: false });
    expect(missing((await call()).current)).toEqual([ids.ben]);
    // Made earlier without signal, arriving now: the later word stands.
    const early = new Date(Date.now() - 60_000).toISOString();
    expect((await tick(rollCallId, ids.ben!, { at: early })).result).toEqual({ here: false });
    expect(missing((await call()).current)).toEqual([ids.ben]);
    expect((await tick(rollCallId, ids.anna!, {}, anna.session)).code).toBe(FORBIDDEN);
    expect((await tick(rollCallId, 'aaaaaaaaaa')).code).toBe(101);
  });

  it('ends with who was missing, and still takes a tick made before', async () => {
    const before = new Date().toISOString();
    await new Promise((r) => setTimeout(r, 5));
    await t.ok('endRollCall', { rollCallId }, helper.session);
    const done = await call();
    expect(done.current).toBeNull();
    expect(missing(done.past[0]!)).toEqual([ids.ben]);
    await new Promise((r) => setTimeout(r, 5));
    expectReason(await tick(rollCallId, ids.ben!), 'ROLL_CALL_ENDED');
    expect((await tick(rollCallId, ids.ben!, { at: before })).result).toEqual({ here: true });
    expect(missing((await call()).past[0]!)).toEqual([]);
  });

  it('does not expect who sits the step out, and keeps one count a day', async () => {
    await t.ok('skipStep', { tripId, activityId: lunchId, skip: true }, anna.session);
    await t.ok('startRollCall', { tripId, activityId: lunchId }, owner.session);
    const { current, past } = await call();
    // The day's earlier count made room for this one.
    expect(past).toEqual([]);
    expect(current!.activityId).toBe(lunchId);
    expect(current!.expected.map((p) => p.memberId)).not.toContain(ids.anna);
    expect(current!.notExpected.map((p) => p.memberId)).toEqual([ids.anna]);
  });

  it('forgets a member who leaves: the tick and the tags', async () => {
    const { current } = await call();
    await tick(current!.id, ids.ben!);
    const token = (await tags()).tags.find((x) => x.memberId === ids.ben)!.token;
    await t.ok('removeMember', { tripId, memberId: ids.ben }, owner.session);
    expect((await call()).current!.expected.map((p) => p.memberId)).not.toContain(ids.ben);
    expectReason(await t.call('foundTag', { token }), 'LINK_INVALID');
    const row = await new t.server.parse.Query('RollCall').get(current!.id, { useMasterKey: true });
    expect(Object.keys(row.get('ticks') as object)).not.toContain(ids.ben);
  });

  it('is closed to everyone but the functions', async () => {
    for (const name of ['TripTag', 'RollCall'])
      await expect(
        new t.server.parse.Query(name).find({ sessionToken: owner.session }),
      ).rejects.toThrow();
    const trip = await new t.server.parse.Query('Trip').get(tripId, {
      sessionToken: helper.session,
    });
    expect(trip.get('tagPhone')).toBeUndefined();
  });
});
