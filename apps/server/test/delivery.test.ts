import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { notify, type NotifyInput } from '../src/cloud/notify';
import { sendAwayPushes } from '../src/delivery/away';
import { sendDueDigests } from '../src/delivery/digests';
import { runDeliveries } from '../src/delivery/queue';
import { sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/**
 * Email and sending in the background (docs/plans/web-push.md, section 8):
 * the worker's delivery queue (D14), digests for email that can wait (D11),
 * the morning push after quiet hours (D12), and pickup and drop-off changes
 * counted as important (D13). These tests run the worker's way: notify()
 * queues, then the worker's loop sends.
 */
let t: TestServer;
let mongo: MongoClient;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let tripId: string;

const pushes: { url: string; status: number }[] = [];
const answers = new Map<string, { status: number; retryAfter?: string }>();

beforeAll(async () => {
  t = await startTestServer({
    env: { PUSH_HOSTS: 'push.test', NOTIFY_DELIVERY: 'worker' },
    fetch: async (input) => {
      const url = String(input);
      const answer = answers.get(url) ?? { status: 201 };
      pushes.push({ url, status: answer.status });
      return new Response(null, {
        status: answer.status,
        headers: answer.retryAfter ? { 'Retry-After': answer.retryAfter } : {},
      });
    },
  });
  mongo = new MongoClient(t.databaseUri);
  await mongo.connect();
  [owner, anna, ben] = await Promise.all([t.signIn('olivia'), t.signIn('anna'), t.signIn('ben')]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  for (const user of [anna, ben]) await t.join(tripId, owner, user);
  for (const user of [anna, ben])
    await t.api('PUT', `/users/${user.id}`, {
      session: user.session,
      body: { prefs: { quietHours: { on: false, from: '22:00', to: '07:00' } } },
    });
  await worker();
});
afterAll(async () => {
  await mongo?.close();
  await t?.close();
});

const jobs = () => ({ Parse: t.server.parse, deps: t.deps, db: mongo.db() });
const worker = (at = new Date()) => runDeliveries(jobs(), at);
const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000);
const hoursFromNow = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const deliveries = () => mongo.db().collection('Delivery');
const userPtr = (user: TestUser) => t.server.parse.User.createWithoutData(user.id);
const trip = () => t.server.parse.Object.extend('Trip').createWithoutData(tripId);

function phone(name: string, timeZone = 'Europe/Stockholm') {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    endpoint: `https://push.test/${name}`,
    keys: {
      p256dh: ecdh.getPublicKey().toString('base64url'),
      auth: crypto.randomBytes(16).toString('base64url'),
    },
    timeZone,
  };
}
const sentTo = (endpoint: string) => pushes.filter((p) => p.url === endpoint && p.status === 201);

const annaPhone = phone('anna');

const say = (
  users: TestUser[],
  kind: NotifyInput['kind'],
  payload: Record<string, string>,
  extra = {},
) =>
  notify(t.server.parse, t.deps, {
    users: users.map(userPtr),
    trip: trip(),
    kind,
    payload: { tripId, ...payload },
    ...extra,
  });

describe('the delivery queue (D14)', () => {
  it('answers at once and leaves the sending to the worker, safety first', async () => {
    await t.ok('savePushSubscription', annaPhone, anna.session);
    const mails = t.mailer.outbox.length;
    await say(
      [anna, ben],
      'safety_check',
      { name: 'Olivia', checkId: 'C1' },
      {
        email: {
          kind: 'safetyCheck',
          path: `/trips/${tripId}`,
          params: () => ({ trip: 'Kick-off', name: 'Olivia', message: '' }),
        },
      },
    );
    // Saved in the bell, queued: nothing sent yet.
    expect(t.mailer.outbox.length).toBe(mails);
    expect(sentTo(annaPhone.endpoint)).toHaveLength(0);
    const queued = await deliveries().find({ status: 'pending' }).toArray();
    expect(queued).toHaveLength(2);
    expect(queued.every((d) => d.priority === 0)).toBe(true);

    // Two workers at once: each row is sent once.
    await Promise.all([worker(), worker()]);
    expect(t.mailer.outbox.length).toBe(mails + 2);
    expect(sentTo(annaPhone.endpoint)).toHaveLength(1);
    expect(await deliveries().countDocuments({ status: 'sent' })).toBeGreaterThanOrEqual(2);
  });

  it('tries a failed push again later, honouring Retry-After, without sending the email twice', async () => {
    answers.set(annaPhone.endpoint, { status: 429, retryAfter: '120' });
    const mails = t.mailer.outbox.length;
    await say(
      [anna],
      'safety_check',
      { name: 'Olivia', checkId: 'C2' },
      {
        email: {
          kind: 'safetyCheck',
          path: `/trips/${tripId}`,
          params: () => ({ trip: 'Kick-off', name: 'Olivia', message: '' }),
        },
      },
    );
    await worker();
    expect(t.mailer.outbox.length).toBe(mails + 1);
    const row = await deliveries().findOne({ status: 'pending' });
    expect(row?.email).toBeUndefined();
    expect(row?.push?.phones).toHaveLength(1);
    // Not before the push service said.
    expect(row!.sendAfter.getTime()).toBeGreaterThan(Date.now() + 100_000);
    await worker(minutesFromNow(1));
    expect(sentTo(annaPhone.endpoint)).toHaveLength(1);

    answers.delete(annaPhone.endpoint);
    await worker(minutesFromNow(3));
    expect(sentTo(annaPhone.endpoint)).toHaveLength(2);
    expect(t.mailer.outbox.length).toBe(mails + 1);
    expect(await deliveries().countDocuments({ status: 'pending' })).toBe(0);
  });

  it('gives up after three tries, and takes over a row whose worker stopped', async () => {
    answers.set(annaPhone.endpoint, { status: 500 });
    await say([anna], 'safety_check', { name: 'Olivia', checkId: 'C3' });
    for (const minutes of [0, 2, 5]) await worker(minutesFromNow(minutes));
    expect(await deliveries().countDocuments({ status: 'failed' })).toBe(1);
    answers.delete(annaPhone.endpoint);

    // A worker claimed this one and stopped: its lease runs out, another sends it.
    await say([anna], 'safety_check', { name: 'Olivia', checkId: 'C4' });
    await deliveries().updateMany(
      { status: 'pending' },
      { $set: { status: 'sending', leaseUntil: new Date(Date.now() - 1000) } },
    );
    const before = sentTo(annaPhone.endpoint).length;
    await worker();
    expect(sentTo(annaPhone.endpoint)).toHaveLength(before + 1);
  });
});

describe('emails that can wait (D11)', () => {
  const digests = () => mongo.db().collection('EmailDigest');

  it('gathers changes further ahead into one email; urgent ones go at once', async () => {
    const mails = t.mailer.outbox.length;
    const change = (activity: string, extra = {}) =>
      say(
        [ben],
        'activity_changed',
        { activity, activityId: activity.replace(/\W/g, '') },
        {
          email: {
            kind: 'activityChanged',
            path: `/trips/${tripId}`,
            params: () => ({ trip: 'Kick-off', activity, changes: 'new time 12:30' }),
          },
          ...extra,
        },
      );
    for (const step of ['Boat', 'Lunch', 'Museum']) await change(step);
    await worker();
    expect(t.mailer.outbox.length).toBe(mails);
    const open = await digests().findOne({ kind: 'changes', status: 'open' });
    expect(open?.items).toHaveLength(3);
    // 30 minutes after the last change, at most 2 hours after the first.
    expect(open!.sendAfter.getTime()).toBeLessThanOrEqual(open!.firstAt.getTime() + 2 * 3600_000);
    expect(open!.sendAfter.getTime()).toBeGreaterThan(Date.now() + 25 * 60_000);

    // Tonight's change does not wait.
    await change('Dinner', { urgent: true });
    await worker();
    expect(t.mailer.outbox.length).toBe(mails + 1);
    expect(t.mailer.outbox.at(-1)!.subject).toBe('Kick-off: Dinner has changed');

    await sendDueDigests(jobs(), minutesFromNow(31));
    const digest = t.mailer.outbox.at(-1)!;
    expect(t.mailer.outbox.length).toBe(mails + 2);
    expect(digest.to).toBe(ben.email);
    expect(digest.subject).toBe('Archipelago kick-off: changes to the plan');
    for (const step of ['Boat', 'Lunch', 'Museum'])
      expect(digest.text).toContain(`${step} has changed.`);
    expect(digest.text).toContain('new time 12:30');
  });

  it('sends changes at most every 3 hours, and drops a digest whose email was turned off', async () => {
    await say(
      [ben],
      'activity_changed',
      { activity: 'Kayak', activityId: 'Kayak' },
      {
        email: {
          kind: 'activityChanged',
          path: `/trips/${tripId}`,
          params: () => ({ trip: 'Kick-off', activity: 'Kayak', changes: 'new place' }),
        },
      },
    );
    await worker();
    const open = await digests().findOne({ kind: 'changes', status: 'open' });
    expect(open!.sendAfter.getTime()).toBeGreaterThan(Date.now() + 2.5 * 3600_000);

    await t.api('PUT', `/users/${ben.id}`, {
      session: ben.session,
      body: { prefs: { notify: { plan: { email: false } } } },
    });
    const mails = t.mailer.outbox.length;
    await sendDueDigests(jobs(), minutesFromNow(4 * 60));
    expect(t.mailer.outbox.length).toBe(mails);
    await t.api('PUT', `/users/${ben.id}`, {
      session: ben.session,
      body: { prefs: { quietHours: { on: false, from: '22:00', to: '07:00' } } },
    });
  });
});

describe('while you were away (D12)', () => {
  const quietPhone = phone('anna-utc', 'UTC');
  const clock = (h: number) => new Date(Date.now() + h * 3600_000).toISOString().slice(11, 16);

  it('sends what quiet hours held as one push when they end, if still unread', async () => {
    await t.ok('deletePushSubscription', { endpoint: annaPhone.endpoint }, anna.session);
    await t.ok('savePushSubscription', quietPhone, anna.session);
    // The safety checks above went to Anna's phone seconds ago: an hour back, so the
    // 2-minute gap between ordinary ones (D10) does not hold this test's nudges.
    await mongo
      .db()
      .collection('Notification')
      .updateMany(
        { _p_user: '_User$' + anna.id },
        { $set: { _created_at: new Date(Date.now() - 3600_000) } },
      );
    await t.api('PUT', `/users/${anna.id}`, {
      session: anna.session,
      body: { prefs: { quietHours: { on: true, from: clock(-1), to: clock(2) } } },
    });
    const nudge = (action: string) => say([anna], 'nudge', { organizer: 'Olivia', action }, {});
    await nudge('RSVP');
    await worker();
    expect(sentTo(quietPhone.endpoint)).toHaveLength(0);
    const held = await mongo
      .db()
      .collection('Notification')
      .findOne({ _p_user: `_User$${anna.id}`, 'delivery.held': 'quiet' });
    expect(held?.delivery.heldUntil).toBeGreaterThan(Date.now() + 110 * 60_000);

    // Still quiet: nothing. Once over: one push, in the notification's own words.
    expect(await sendAwayPushes(jobs(), minutesFromNow(30))).toBe(0);
    expect(await sendAwayPushes(jobs(), minutesFromNow(125))).toBe(1);
    expect(sentTo(quietPhone.endpoint)).toHaveLength(1);
    expect(await sendAwayPushes(jobs(), minutesFromNow(126))).toBe(0);

    // An hour later (the limits look at when notifications were made): two held
    // give one "While you were away"; one already read is not counted.
    await mongo
      .db()
      .collection('Notification')
      .updateMany(
        { _p_user: '_User$' + anna.id },
        { $set: { _created_at: new Date(Date.now() - 3600_000) } },
      );
    await nudge('Menu');
    await nudge('Bus');
    await mongo
      .db()
      .collection('Notification')
      .updateOne(
        { _p_user: `_User$${anna.id}`, 'delivery.held': 'quiet', 'payload.action': 'Bus' },
        { $set: { readAt: new Date() } },
      );
    await nudge('Boots');
    expect(await sendAwayPushes(jobs(), minutesFromNow(125))).toBe(1);
    expect(sentTo(quietPhone.endpoint)).toHaveLength(2);
    const away = await mongo
      .db()
      .collection('Notification')
      .find({ _p_user: `_User$${anna.id}`, 'delivery.tag': 'away' })
      .toArray();
    // Recorded once, on the newest, as one ordinary phone notification.
    expect(away.map((n) => n.payload.action).sort()).toEqual(['Boots', 'RSVP']);
  });
});

describe('pickup and drop-off (D13)', () => {
  it('tells those going when a transport step’s pickup moves, not when its booking reference does', async () => {
    const startAt = hoursFromNow(30);
    const bus = (config: Record<string, unknown>, activityId?: string) => ({
      tripId,
      ...(activityId ? { activityId } : {}),
      type: 'transport',
      title: { default: 'Bus to the harbour' },
      startAt,
      config: {
        mode: 'bus',
        from: { name: 'Central station' },
        to: { name: 'Harbour' },
        travel: { group: true, rideshare: false, own: false },
        ...config,
      },
    });
    const { activityId } = await t.ok('saveActivity', bus({}), owner.session);
    const told = () =>
      mongo
        .db()
        .collection('Notification')
        .countDocuments({
          _p_user: `_User$${ben.id}`,
          kind: 'activity_changed',
          'payload.activityId': activityId,
        });
    await t.ok('saveActivity', bus({ bookingRef: 'AB123' }, activityId), owner.session);
    expect(await told()).toBe(0);
    await t.ok(
      'saveActivity',
      bus({ bookingRef: 'AB123', from: { name: 'Stureplan' } }, activityId),
      owner.session,
    );
    expect(await told()).toBe(1);
    await worker();
    const item = (await mongo
      .db()
      .collection('EmailDigest')
      .findOne({ _p_user: `_User$${ben.id}`, kind: 'changes', status: 'open' }))!.items.at(-1);
    expect(item.detail).toBe('new pickup Stureplan');
  });
});
