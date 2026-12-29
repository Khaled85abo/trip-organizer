import { MongoClient } from 'mongodb';
import { capsulePhase, capsuleTimes } from '@trip-organizer/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rememberTrips } from '../src/cloud/moments/capsule';
import {
  expectReason,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
} from './harness';

/** The time capsule and the anniversary (docs/plans/shared-moments.md, section 7). */
let t: TestServer;
let mongo: MongoClient;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let tripId: string;
let annaRow: string;

const DAY = 86_400_000;
const midnight = (offset: number) =>
  new Date(Math.floor(Date.now() / DAY) * DAY + offset * DAY).toISOString();

beforeAll(async () => {
  t = await startTestServer();
  mongo = await MongoClient.connect(t.databaseUri);
  [owner, anna, ben] = (await Promise.all(['olivia', 'anna', 'ben'].map((n) => t.signIn(n)))) as [
    TestUser,
    TestUser,
    TestUser,
  ];
  tripId = (await t.ok('createTrip', { ...sampleTrip, timeZone: 'UTC' }, owner.session)).tripId;
  annaRow = await t.join(tripId, owner, anna);
  await t.join(tripId, owner, ben);
});
afterAll(async () => {
  await mongo?.close();
  await t?.close();
});

/** Moves the trip, counted in days from today, as if the time had passed. */
const move = (from: number, to: number, status = 'live') =>
  t.api('PUT', `/classes/Trip/${tripId}`, {
    master: true,
    body: {
      startDate: { __type: 'Date', iso: midnight(from) },
      endDate: { __type: 'Date', iso: midnight(to) },
      status,
    },
  });
const see = (user: TestUser) => t.ok('capsule', { tripId }, user.session);
const write = (user: TestUser, audience: string, text: string) =>
  t.call('saveCapsuleNote', { tripId, audience, text }, user.session);
const remember = () =>
  rememberTrips({ Parse: t.server.parse, deps: t.deps, db: mongo.db() } as never);

describe('when the capsule can be written and read', () => {
  it('follows the trip’s own days and clock', () => {
    const times = capsuleTimes({
      startDate: new Date('2027-06-10T22:00:00Z'),
      endDate: new Date('2027-06-12T22:00:00Z'),
      timeZone: 'Europe/Stockholm',
    });
    const at = (iso: string) => capsulePhase(times, new Date(iso));
    expect(at('2027-06-11T15:59:00Z')).toBe('early');
    expect(at('2027-06-11T16:00:00Z')).toBe('writing');
    expect(times.sealedAt.toISOString()).toBe('2027-06-13T22:00:00.000Z');
    expect(at('2027-06-20T21:59:00Z')).toBe('writing');
    expect(at('2027-06-20T22:00:00Z')).toBe('sealed');
    expect(at('2028-06-12T21:59:00Z')).toBe('sealed');
    expect(at('2028-06-12T22:00:00Z')).toBe('open');
    // A trip that ended on 29 February is a year old on 1 March.
    expect(
      capsuleTimes({
        startDate: new Date('2028-02-28T00:00:00Z'),
        endDate: new Date('2028-02-29T00:00:00Z'),
        timeZone: 'UTC',
      }).opensAt.toISOString(),
    ).toBe('2029-03-01T00:00:00.000Z');
  });
});

describe('the time capsule', () => {
  it('takes one note to oneself and one to the group, which can be changed during the trip', async () => {
    await move(1, 3);
    expect((await see(anna)).phase).toBe('early');
    expectReason(await write(anna, 'group', 'Too soon'), 'CAPSULE_CLOSED');

    await move(-1, 1);
    expect((await write(anna, 'group', 'I bet Ben falls in the lake')).status).toBe(200);
    expect((await write(anna, 'me', 'Learn to sail')).status).toBe(200);
    expect((await write(anna, 'group', 'I bet Ben falls in the lake twice')).status).toBe(200);
    expect((await write(anna, 'group', 'x'.repeat(601))).code).toBe(142);
    const mine = await see(anna);
    expect(mine).toMatchObject({ phase: 'writing', group: [] });
    expect(mine.mine).toHaveLength(2);
    expect(mine.mine.find((n: any) => n.audience === 'group')).toMatchObject({
      text: 'I bet Ben falls in the lake twice',
      open: true,
    });
  });

  it('is closed to everyone until the anniversary, its authors and the organizers included', async () => {
    for (const user of [owner, ben]) expect(await see(user)).toMatchObject({ mine: [], group: [] });
    for (const session of [owner.session, anna.session])
      expect((await t.api('GET', '/classes/CapsuleNote', { session })).status).not.toBe(200);

    // The week after the trip: a first note still goes in, what is in stays as it was.
    await move(-5, -3, 'wrapped');
    expect((await write(ben, 'group', 'Best rain of my life')).status).toBe(200);
    expectReason(await write(ben, 'group', 'Changed my mind'), 'CAPSULE_CLOSED');
    const sealed = await see(anna);
    expect(sealed.mine.map((n: any) => [n.text, n.open])).toEqual([
      [null, false],
      [null, false],
    ]);
    await move(-20, -18, 'archived');
    expectReason(await write(owner, 'me', 'Too late'), 'CAPSULE_CLOSED');
    expect(await see(owner)).toMatchObject({ phase: 'sealed', group: [] });
    const annas = sealed.mine.find((n: any) => n.audience === 'group').id;
    expect((await t.call('deleteCapsuleNote', { noteId: annas }, owner.session)).code).toBe(119);
  });

  it('opens a year after the last day, and everyone hears of it once', async () => {
    await move(-362, -360, 'archived');
    expect(await remember()).toEqual({ remembered: 0 });
    await move(-370, -368, 'archived');
    // Ben wants no such emails.
    await t.api('PUT', `/users/${ben.id}`, {
      session: ben.session,
      body: { prefs: { notify: { memories: { email: false } } } },
    });
    const before = t.mailer.outbox.length;
    expect(await Promise.all([remember(), remember()])).toContainEqual({ remembered: 1 });
    expect(await remember()).toEqual({ remembered: 0 });
    const bell = (await t.api('GET', '/classes/Notification', { master: true })).body.results;
    const told = bell.filter((n: any) => n.kind === 'anniversary');
    expect(told).toHaveLength(3);
    expect(told[0].payload).toMatchObject({ tripId, notes: 'yes' });
    expect(told.every((n: any) => n.delivery.push === false)).toBe(true);
    const mails = t.mailer.outbox.slice(before);
    expect(mails.map((m) => m.to).sort()).toEqual([anna.email, owner.email].sort());
    expect(mails[0]!.subject).toContain('time capsule');
    // The email says that there are notes, never what they say.
    expect(mails.some((m) => /lake|rain/.test(m.html + m.text))).toBe(false);

    const open = await see(owner);
    expect(open.phase).toBe('open');
    expect(open.group.map((n: any) => n.text).sort()).toEqual([
      'Best rain of my life',
      'I bet Ben falls in the lake twice',
    ]);
    expect(open.mine).toEqual([]);
    // A note to oneself is only for oneself.
    expect(JSON.stringify(open)).not.toContain('sail');
    expect((await see(anna)).mine.map((n: any) => n.text)).toContain('Learn to sail');

    // Its author takes a note back; organizers can remove one to the group, never read another's own.
    const bens = open.group.find((n: any) => n.text.startsWith('Best')).id;
    await t.ok('deleteCapsuleNote', { noteId: bens }, owner.session);
    const own = (await see(anna)).mine.find((n: any) => n.audience === 'me').id;
    expect((await t.call('deleteCapsuleNote', { noteId: own }, owner.session)).code).toBe(119);
  });

  it('loses a member’s notes with the member', async () => {
    const notes = async () =>
      (await t.api('GET', '/classes/CapsuleNote', { master: true })).body.results.length;
    expect(await notes()).toBe(2);
    await move(-1, 1);
    await t.ok('removeMember', { tripId, memberId: annaRow }, owner.session);
    expect(await notes()).toBe(0);
  });
});
