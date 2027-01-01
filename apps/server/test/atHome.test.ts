import { MongoClient, type Db } from 'mongodb';
import Parse from 'parse/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FollowMailView, FollowView, HomeView } from '@trip-organizer/shared';
import type { ParseSdk } from '../src/cloud/types';
import { purgeHome, sendHomeMail } from '../src/worker/homeMail';
import {
  expectForbidden,
  expectReason,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
} from './harness';

/** People at home (docs/plans/people-at-home.md): a member's journeys, and nothing else of the trip. */
let t: TestServer;
let mongo: MongoClient;
let db: Db;
let olivia: TestUser;
let anna: TestUser;
let ben: TestUser;
let cleo: TestUser;
let tripId: string;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const from = (ms: number) => new Date(Date.now() + ms).toISOString();
const day = (ms: number) => from(ms).slice(0, 10);

const home = (user: TestUser, trip = tripId): Promise<HomeView> =>
  t.ok('myHome', { tripId: trip }, user.session);
const link = async (user: TestUser, name = 'Mum and Dad', locale = 'ar') => {
  const { linkId } = await t.ok('saveHomeLink', { tripId, name, locale }, user.session);
  return { linkId, token: (await home(user)).links.find((l) => l.id === linkId)!.token! };
};
const follow = (token: string): Promise<FollowView> => t.ok('followView', { token });
const step = (config: object, startAt: string, endAt: string | undefined, more: object = {}) =>
  t
    .ok(
      'saveActivity',
      {
        tripId,
        type: 'transport',
        title: { default: 'SECRET step' },
        startAt,
        endAt,
        config,
        ...more,
      },
      olivia.session,
    )
    .then((r) => r.activityId as string);
const job = () => ({ Parse: Parse as unknown as ParseSdk, deps: t.deps, db });
const mailTo = (email: string) => t.mailer.outbox.filter((m) => m.to === email);
const mailToken = (text: string) => text.match(/\/follow\/mail\/([A-Za-z0-9_-]{43})/)![1]!;

beforeAll(async () => {
  t = await startTestServer();
  mongo = await new MongoClient(t.databaseUri).connect();
  db = mongo.db();
  [olivia, anna, ben, cleo] = (await Promise.all(
    ['olivia', 'anna', 'ben', 'cleo'].map((name) => t.signIn(name)),
  )) as [TestUser, TestUser, TestUser, TestUser];
  ({ tripId } = await t.ok(
    'createTrip',
    {
      ...sampleTrip,
      title: { default: 'SECRET trip' },
      startDate: day(-24 * HOUR),
      endDate: day(5 * 24 * HOUR),
    },
    olivia.session,
  ));
  await t.join(tripId, olivia, anna);
  await t.join(tripId, olivia, ben);
  await t.api('PUT', `/classes/Trip/${tripId}`, { master: true, body: { status: 'live' } });
});
afterAll(async () => {
  await mongo?.close();
  await t?.close();
});

describe('people at home', () => {
  let flight: string;
  let coach: string;
  let token: string;
  let linkId: string;

  it('see the journeys of one member, and nothing else of the trip', async () => {
    flight = await step(
      {
        mode: 'flight',
        operator: 'SECRET charter',
        vehicle: 'SK 1415',
        bookingRef: 'SECRET-PNR',
        from: { name: 'Arlanda', address: 'SECRET street' },
        to: { name: 'Paris CDG' },
      },
      from(2 * HOUR),
      from(4 * HOUR),
      {
        description: { default: 'SECRET description' },
        location: { name: 'SECRET place', geo: { lat: 59.1, lng: 18.1 } },
      },
    );
    coach = await step(
      { mode: 'coach', vehicle: 'SECRET coach', from: { name: 'Hotel SECRET' } },
      from(6 * HOUR),
      from(8 * HOUR),
    );
    await step({ mode: 'tram' }, from(9 * HOUR), from(9.5 * HOUR));
    await t.ok(
      'saveActivity',
      {
        tripId,
        type: 'meal',
        title: { default: 'SECRET lunch' },
        startAt: from(5 * HOUR),
        config: { menuMode: 'set' },
      },
      olivia.session,
    );

    ({ linkId, token } = await link(anna));
    const view = await follow(token);
    expect(view.name).toBe('Anna');
    expect(view.legs).toEqual([
      {
        key: '1',
        mode: 'flight',
        from: 'Arlanda',
        to: 'Paris CDG',
        number: 'SK 1415',
        startAt: expect.any(String),
        endAt: expect.any(String),
        delayMinutes: null,
        cancelled: false,
        onboardAt: null,
        arrivedAt: null,
      },
      expect.objectContaining({ key: '2', mode: 'coach', from: null, to: null, number: null }),
    ]);
    const said = JSON.stringify(view);
    for (const secret of ['SECRET', tripId, flight, coach, olivia.id, anna.id, anna.email, 'Ben'])
      expect(said).not.toContain(secret);
  });

  it('see what the member switches on, and not what they switch off', async () => {
    const legs = (await home(anna)).legs;
    const tram = legs.find((l) => l.mode === 'tram')!;
    expect(legs.map((l) => [l.mode, l.shown])).toEqual([
      ['flight', true],
      ['coach', true],
      ['tram', false],
    ]);
    await t.ok('showHomeLeg', { tripId, legId: tram.id, shown: true }, anna.session);
    await t.ok('showHomeLeg', { tripId, legId: coach, shown: false }, anna.session);
    expect((await follow(token)).legs.map((l) => l.mode)).toEqual(['flight', 'tram']);
    // Another member's page is their own.
    const bens = await link(ben, 'Sam', 'en');
    expect((await follow(bens.token)).legs.map((l) => l.mode)).toEqual(['flight', 'coach']);
  });

  it('see the journeys a member adds, which nobody on the trip does', async () => {
    const own = {
      tripId,
      mode: 'flight',
      from: 'Malmö',
      to: 'Arlanda',
      startAt: from(-3 * HOUR),
      endAt: from(-2 * HOUR),
    };
    const { id } = await t.ok('saveOwnJourney', own, anna.session);
    expect((await follow(token)).legs[0]).toMatchObject({ from: 'Malmö', to: 'Arlanda' });
    expect((await home(olivia)).legs.some((l) => l.own)).toBe(false);
    expect(
      (await t.call('saveOwnJourney', { ...own, endAt: own.startAt }, anna.session)).status,
    ).toBe(400);
    await t.ok('deleteOwnJourney', { tripId, id }, anna.session);
    expect((await follow(token)).legs.some((l) => l.from === 'Malmö')).toBe(false);
  });

  it('are not shown times that are not the member’s', async () => {
    const choosable = await step(
      { mode: 'train', travel: { group: true, rideshare: true, own: true } },
      from(20 * HOUR),
      from(23 * HOUR),
    );
    const mine = async () => (await home(anna)).legs.find((l) => l.id === choosable)!;
    const seen = async () => (await follow(token)).legs.filter((l) => l.mode !== 'tram').length;
    expect((await mine()).blocked).toBe('undecided');
    expect(await seen()).toBe(1);
    const choose = (way: string) =>
      t.ok('saveChoice', { activityId: choosable, value: { way } }, anna.session);
    await choose('own');
    expect((await mine()).blocked).toBe('ownWay');
    await choose('rideshare');
    expect(await mine()).toMatchObject({ blocked: null, mode: 'car', from: null });
    await choose('group');
    expect(await mine()).toMatchObject({ blocked: null, mode: 'train' });
    expect(await seen()).toBe(2);
    // Sat out, it is no longer a journey of hers.
    await t.ok('skipStep', { tripId, activityId: choosable, skip: true }, anna.session);
    expect(await mine()).toBeUndefined();
    await t.ok('deleteActivity', { activityId: choosable }, olivia.session);
  });

  it('read landed only when the member says so, at the time they tapped', async () => {
    const report = (what: string, at: string, on = true, legId = flight, user = anna) =>
      t.call('reportHomeLeg', { tripId, legId, what, on, at }, user.session);
    expectReason(await report('arrived', from(0)), 'LEG_NOT_NOW');
    expect((await report('onboard', from(0))).status).toBe(200);
    expect((await follow(token)).legs[0]).toMatchObject({
      onboardAt: expect.any(String),
      arrivedAt: null,
    });
    // A phone that had no signal: half an hour ago is when it was.
    const moved = { startAt: from(-3 * HOUR), endAt: from(-1 * HOUR) };
    await db
      .collection<{ _id: string }>('Activity')
      .updateOne(
        { _id: flight },
        { $set: { startAt: new Date(moved.startAt), endAt: new Date(moved.endAt) } },
      );
    const tapped = from(-30 * MINUTE);
    expect((await report('arrived', tapped)).status).toBe(200);
    expect((await follow(token)).legs[0]!.arrivedAt).toBe(tapped);
    // Never in the future, and nobody else's word.
    await report('arrived', from(HOUR));
    expect(Date.parse((await follow(token)).legs[0]!.arrivedAt!)).toBeLessThanOrEqual(Date.now());
    expect((await home(ben)).legs.find((l) => l.id === flight)!.arrivedAt).toBeNull();
    expect((await report('arrived', from(0), true, flight, cleo)).status).not.toBe(200);
    await report('arrived', from(0), false);
    expect((await follow(token)).legs[0]!.arrivedAt).toBeNull();
  });

  it('hear of a delay the bus company reports', async () => {
    await t.ok('showHomeLeg', { tripId, legId: coach, shown: true }, anna.session);
    const set = (liveStatus: object) =>
      t.api('PUT', `/classes/Activity/${coach}`, { master: true, body: { liveStatus } });
    const delay = async () =>
      (await follow(token)).legs.find((l) => l.mode === 'coach')!.delayMinutes;
    await set({ kind: 'delayed', delayMinutes: 40, text: 'SECRET engine', at: from(0) });
    expect(await delay()).toBe(40);
    expect(JSON.stringify(await follow(token))).not.toContain('SECRET');
    await set({ kind: 'on_time', at: from(0) });
    expect(await delay()).toBeNull();
  });

  it('are nobody’s business: not the organizers’, nor an outsider’s', async () => {
    expect((await home(olivia)).links).toEqual([]);
    for (const name of ['HomeLink', 'HomeEmail', 'HomeJourney'])
      for (const user of [olivia, anna])
        expectForbidden(await t.api('GET', `/classes/${name}`, { session: user.session }));
    for (const fn of ['renewHomeLink', 'deleteHomeLink'])
      for (const user of [olivia, ben, cleo])
        expect((await t.call(fn, { linkId }, user.session)).status).not.toBe(200);
    expect((await t.call('myHome', { tripId }, cleo.session)).status).not.toBe(200);
    expectReason(await t.call('followView', { token: 'x'.repeat(43) }), 'LINK_INVALID');
    // The database alone opens nothing: neither the token nor anything it can be read from.
    const row = await db
      .collection<{ _id: string; seed: string }>('HomeLink')
      .findOne({ _id: linkId });
    expect(JSON.stringify(row)).not.toContain(token);
    expectReason(await t.call('followView', { token: row!.seed }), 'LINK_INVALID');
  });
});

describe('emails to people at home', () => {
  const mum = 'mum@example.test';
  const ask = (token: string, email = mum) =>
    t.call('followEmail', { token, email, locale: 'sv', timeZone: 'Europe/Stockholm' });
  let token: string;
  let linkId: string;
  let flight: string;
  let stop: string;

  it('go to nobody who has not said yes in their own inbox', async () => {
    flight = await step(
      { mode: 'flight', vehicle: 'SK 99', from: { name: 'Nice' }, to: { name: 'Oslo' } },
      from(2 * HOUR),
      from(4 * HOUR),
    );
    ({ token, linkId } = await link(ben, 'Mum', 'sv'));
    expect((await ask(token)).result).toEqual({ asked: true });
    await ask(token, 'MUM@example.test');
    expect(mailTo(mum)).toHaveLength(1);
    await sendHomeMail(job());
    expect(mailTo(mum)).toHaveLength(1);

    stop = mailToken(mailTo(mum)[0]!.text);
    const page: FollowMailView = await t.ok('followMail', { token: stop });
    expect(page).toEqual({
      name: 'Ben',
      themeId: 'archipelago',
      email: 'm***@example.test',
      on: false,
    });
    await t.ok('setFollowMail', { token: stop, on: true });
  });

  it('tell once that a journey is near, with a way out', async () => {
    await sendHomeMail(job());
    await sendHomeMail(job());
    const mails = mailTo(mum).slice(1);
    const near = mails.filter((m) => m.text.includes('SK 99'));
    expect(near).toHaveLength(1);
    expect(near[0]!.subject).toBe('Ben ska snart resa');
    expect(near[0]!.text).toContain('Flyg SK 99, Nice – Oslo');
    expect(near[0]!.text).toContain(`/sv/follow/${token}`);
    expect(near[0]!.text).toContain(`/sv/follow/mail/${stop}`);
    for (const m of mails) expect(m.text + m.html).not.toMatch(/SECRET|\{\w+\}/);
  });

  it('tell of a new time, not of five minutes', async () => {
    const count = () => mailTo(mum).filter((m) => m.text.includes('SK 99')).length;
    const delay = (delayMinutes: number) =>
      t.api('PUT', `/classes/Activity/${flight}`, {
        master: true,
        body: { liveStatus: { kind: 'delayed', delayMinutes, at: from(0) } },
      });
    await delay(5);
    await sendHomeMail(job());
    expect(count()).toBe(1);
    await delay(45);
    await sendHomeMail(job());
    await sendHomeMail(job());
    expect(count()).toBe(2);
    expect(mailTo(mum).at(-1)!.subject).toBe('Ny tid: Ben reser');
  });

  it('tell that the member has landed, a minute after they said so', async () => {
    await db.collection<{ _id: string }>('Activity').updateOne(
      { _id: flight },
      {
        $set: { startAt: new Date(Date.now() - 2 * HOUR), endAt: new Date(Date.now() - MINUTE) },
        $unset: { liveStatus: '' },
      },
    );
    await sendHomeMail(job());
    const before = mailTo(mum).length;
    await t.ok(
      'reportHomeLeg',
      { tripId, legId: flight, what: 'arrived', on: true, at: from(0) },
      ben.session,
    );
    await sendHomeMail(job());
    expect(mailTo(mum)).toHaveLength(before);
    const later = new Date(Date.now() + 90_000);
    await Promise.all([sendHomeMail(job(), later), sendHomeMail(job(), later)]);
    expect(mailTo(mum)).toHaveLength(before + 1);
    expect(mailTo(mum).at(-1)!.subject).toBe('Ben har landat');
  });

  it('stop with one tap, and the address is forgotten', async () => {
    await t.ok('setFollowMail', { token: stop, on: false });
    expect(await db.collection('HomeEmail').countDocuments({ email: mum })).toBe(0);
    expectReason(await t.call('followMail', { token: stop }), 'LINK_INVALID');
  });

  it('end with the link they were asked for on', async () => {
    await ask(token, 'dad@example.test');
    await t.ok('renewHomeLink', { linkId }, ben.session);
    expectReason(await t.call('followView', { token }), 'LINK_INVALID');
    expect(await db.collection('HomeEmail').countDocuments({})).toBe(0);
  });
});

describe('the end of it', () => {
  it('comes at once when the organizers turn it off', async () => {
    const { token } = await link(anna, 'Grandma', 'fi');
    const settings = (await t.api('GET', `/classes/Trip/${tripId}`, { master: true })).body
      .settings;
    await t.ok('updateTrip', { tripId, settings: { ...settings, atHome: false } }, olivia.session);
    expectReason(await t.call('followView', { token }), 'LINK_INVALID');
    expect((await home(anna)).on).toBe(false);
    expectReason(
      await t.call('saveHomeLink', { tripId, name: 'Mum', locale: 'en' }, anna.session),
      'AT_HOME_OFF',
    );
    await t.ok('updateTrip', { tripId, settings: { ...settings, atHome: true } }, olivia.session);
    expect((await follow(token)).name).toBe('Anna');
  });

  it('comes with the member who leaves', async () => {
    const { token } = await link(ben, 'Dad', 'en');
    await t.ok('leaveTrip', { tripId }, ben.session);
    expectReason(await t.call('followView', { token }), 'LINK_INVALID');
    expect(await db.collection('HomeLink').countDocuments({ name: 'Dad' })).toBe(0);
  });

  it('comes three days after the trip, or a later journey, and leaves nothing', async () => {
    const { token } = await link(anna, 'Mum again', 'en');
    await t.ok(
      'saveOwnJourney',
      { tripId, mode: 'train', from: 'Oslo', to: 'Malmö', startAt: from(12 * 24 * HOUR) },
      anna.session,
    );
    const rows = () => db.collection('HomeLink').countDocuments({});
    await purgeHome(job(), new Date(Date.now() + 14 * 24 * HOUR));
    expect(await rows()).toBeGreaterThan(0);
    expect((await follow(token)).name).toBe('Anna');
    await purgeHome(job(), new Date(Date.now() + 16 * 24 * HOUR));
    expect(await rows()).toBe(0);
    expect(await db.collection('HomeJourney').countDocuments({})).toBe(0);
  });
});
