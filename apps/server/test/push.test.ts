import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { notify, type NotifyInput } from '../src/cloud/notify';
import { pushHostAllowed } from '../src/cloud/push/send';
import { expireOldSessions } from '../src/cloud/users/sessions';
import { loadConfig } from '../src/config';
import { pushTag } from '../src/cloud/push/deliver';
import {
  expectReason,
  lunch,
  ptr,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
  where,
} from './harness';

/**
 * Notifications on the phone (docs/plans/web-push.md): phones saved for a
 * session and only on real push services, messages encrypted and signed with
 * what the bell says, the member's groups and quiet hours, and nothing after
 * the sign-in ends. The push service is stubbed through `deps.fetch`; each
 * test phone has a real key pair, so the test decrypts what a phone would show.
 */
let t: TestServer;
let mongo: MongoClient;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let tripId: string;

interface Sent {
  url: string;
  headers: Record<string, string>;
  body: Uint8Array;
  redirect: string | undefined;
}
const sent: Sent[] = [];
const answers = new Map<string, number>();

beforeAll(async () => {
  t = await startTestServer({
    env: { PUSH_HOSTS: 'push.test' },
    fetch: async (input, init) => {
      const url = String(input);
      sent.push({
        url,
        headers: init?.headers as Record<string, string>,
        body: init?.body as Uint8Array,
        redirect: init?.redirect,
      });
      return new Response(null, { status: answers.get(url) ?? 201 });
    },
  });
  mongo = new MongoClient(t.databaseUri);
  await mongo.connect();
  [owner, anna, ben] = await Promise.all([t.signIn('olivia'), t.signIn('anna'), t.signIn('ben')]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  for (const user of [anna, ben]) await t.join(tripId, owner, user);
  // Deterministic: quiet hours off unless a test turns them on; Ben reads Swedish.
  await setPrefs(anna, { quietHours: { on: false, from: '22:00', to: '07:00' } });
  await setPrefs(ben, { quietHours: { on: false, from: '22:00', to: '07:00' } }, { locale: 'sv' });
});
afterAll(async () => {
  await mongo?.close();
  await t?.close();
});

async function setPrefs(user: TestUser, prefs: Record<string, unknown>, extra = {}) {
  const res = await t.api('PUT', `/users/${user.id}`, {
    session: user.session,
    body: { prefs, ...extra },
  });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

interface TestPhone {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  timeZone: string;
  ecdh: crypto.ECDH;
  secret: Buffer;
}

function phone(name: string, timeZone = 'Europe/Stockholm'): TestPhone {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const secret = crypto.randomBytes(16);
  return {
    endpoint: `https://push.test/${name}`,
    keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: secret.toString('base64url') },
    timeZone,
    ecdh,
    secret,
  };
}
const subscription = (p: TestPhone) => ({
  endpoint: p.endpoint,
  keys: p.keys,
  timeZone: p.timeZone,
});
const turnOn = (user: TestUser, p: TestPhone) =>
  t.ok('savePushSubscription', subscription(p), user.session);

/** What a phone decrypts (RFC 8291, aes128gcm, one record). */
function decrypt(p: TestPhone, body: Uint8Array) {
  const data = Buffer.from(body);
  const salt = data.subarray(0, 16);
  const idLength = data[20]!;
  const serverKey = data.subarray(21, 21 + idLength);
  const record = data.subarray(21 + idLength);
  const hmac = (key: Buffer, input: Buffer) =>
    crypto.createHmac('sha256', key).update(input).digest();
  const ikm = hmac(
    hmac(p.secret, p.ecdh.computeSecret(serverKey)),
    Buffer.concat([
      Buffer.from('WebPush: info\u0000'),
      p.ecdh.getPublicKey(),
      serverKey,
      Buffer.from([1]),
    ]),
  );
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\u0000\u0001')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\u0000\u0001')).subarray(0, 12);
  const decipher = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(record.subarray(record.length - 16));
  const plain = Buffer.concat([
    decipher.update(record.subarray(0, record.length - 16)),
    decipher.final(),
  ]);
  let end = plain.length - 1;
  while (end > 0 && plain[end] === 0) end--;
  return JSON.parse(plain.subarray(0, end).toString('utf8')) as Record<string, unknown>;
}

const sentTo = (p: TestPhone) => sent.filter((s) => s.url === p.endpoint);
const lastTo = (p: TestPhone) => {
  const last = sentTo(p).at(-1);
  if (!last) throw new Error(`Nothing sent to ${p.endpoint}`);
  return { ...last, message: decrypt(p, last.body) };
};
const rows = (where: Record<string, unknown>) =>
  mongo.db().collection('PushSubscription').find(where).toArray();
const sessionId = async (user: TestUser) =>
  (await mongo.db().collection('_Session').findOne({ _session_token: user.session }))!._id;
const latestNotification = (user: TestUser, kind: string) =>
  mongo
    .db()
    .collection('Notification')
    .find({ _p_user: `_User$${user.id}`, kind })
    .sort({ _created_at: -1 })
    .limit(1)
    .next();
const hoursFromNow = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

const annaPhone = phone('anna');
const benPhone = phone('ben');

describe('phones', () => {
  it('get the server’s key, made once and kept, which no client reads', async () => {
    const first = await t.ok<{ publicKey: string }>('pushConfig', {}, anna.session);
    const again = await t.ok<{ publicKey: string }>('pushConfig', {}, ben.session);
    expect(first.publicKey).toMatch(/^[A-Za-z0-9_-]{87}$/);
    expect(again.publicKey).toBe(first.publicKey);
    expect(await mongo.db().collection('ServerKey').countDocuments()).toBe(1);
    for (const className of ['ServerKey', 'PushSubscription'])
      expect(
        (await t.api('GET', `/classes/${className}`, { session: anna.session })).status,
      ).not.toBe(200);
    expect((await t.call('pushConfig', {})).status).not.toBe(200);
  });

  it('are saved only on a real push service, for the session that turned them on', async () => {
    expectReason(
      await t.call(
        'savePushSubscription',
        { ...subscription(annaPhone), endpoint: 'https://169.254.169.254/latest' },
        anna.session,
      ),
      'PUSH_SERVICE',
    );
    expect(
      (
        await t.call(
          'savePushSubscription',
          { ...subscription(annaPhone), endpoint: 'http://push.test/plain' },
          anna.session,
        )
      ).code,
    ).toBe(142);
    await turnOn(anna, annaPhone);
    await turnOn(ben, benPhone);
    const [row] = await rows({ endpoint: annaPhone.endpoint });
    expect(row?._p_user).toBe(`_User$${anna.id}`);
    expect(row?.session).toBe(await sessionId(anna));
    expect(row?.timeZone).toBe('Europe/Stockholm');
    expect(row?._acl ?? {}).toEqual({});
  });

  it('only call the browsers’ push services, over https on the default port', () => {
    for (const ok of [
      'https://fcm.googleapis.com/fcm/send/x',
      'https://web.push.apple.com/abc',
      'https://wns2-par02p.notify.windows.com/w/?token=x',
      'https://updates.push.services.mozilla.com/wpush/v2/x',
    ])
      expect(pushHostAllowed(ok)).toBe(true);
    for (const bad of [
      'http://fcm.googleapis.com/fcm/send/x',
      'https://fcm.googleapis.com:8443/x',
      'https://user@fcm.googleapis.com/x',
      'https://notify.windows.com.evil.test/x',
      'https://evilnotify.windows.com/x',
      'https://10.0.0.1/x',
      'https://localhost/x',
      'not a url',
    ])
      expect(pushHostAllowed(bad)).toBe(false);
    expect(pushHostAllowed('https://push.test/x', ['push.test'])).toBe(true);
  });
});

describe('sending', () => {
  it('sends what the bell says, encrypted and signed, in each member’s language', async () => {
    const { publicKey } = await t.ok<{ publicKey: string }>('pushConfig', {}, anna.session);
    const { checkId } = await t.ok('startSafetyCheck', { tripId }, owner.session);

    const toAnna = lastTo(annaPhone);
    expect(toAnna.redirect).toBe('error');
    expect(toAnna.headers.Authorization).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
    expect(toAnna.headers.Authorization).toContain(`k=${publicKey}`);
    expect(toAnna.headers['Content-Encoding']).toBe('aes128gcm');
    expect(toAnna.headers.Urgency).toBe('high');
    expect(toAnna.headers.TTL).toBe('43200');
    expect(toAnna.headers.Topic).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(toAnna.message).toEqual({
      title: 'Are you safe?',
      body: 'Olivia is asking: are you safe? Tap to answer.',
      url: `/en/trips/${tripId}`,
      tag: `safety-${checkId}`,
      urgent: true,
      lang: 'en',
      dir: 'ltr',
    });
    expect(lastTo(benPhone).message).toMatchObject({
      title: 'Är du i säkerhet?',
      body: 'Olivia frågar: är du i säkerhet? Tryck för att svara.',
      url: `/sv/trips/${tripId}`,
      lang: 'sv',
    });
    expect((await latestNotification(anna, 'safety_check'))?.delivery).toEqual({
      email: true,
      push: true,
      urgent: true,
      budget: 'general',
      tag: `safety-${checkId}`,
    });
    await t.ok('closeSafetyCheck', { checkId }, owner.session);
  });

  it('follows each member’s groups, for the phone and for email', async () => {
    // A step this afternoon: worth a phone (D7).
    const { activityId } = await t.ok(
      'saveActivity',
      lunch(tripId, { startAt: hoursFromNow(5), choiceDeadline: hoursFromNow(1) }),
      owner.session,
    );
    await setPrefs(anna, {
      quietHours: { on: false, from: '22:00', to: '07:00' },
      notify: { plan: { push: false, email: false } },
    });
    const before = { anna: sentTo(annaPhone).length, mail: t.mailer.outbox.length };
    await t.ok(
      'saveActivity',
      lunch(tripId, { activityId, startAt: hoursFromNow(6), choiceDeadline: hoursFromNow(1) }),
      owner.session,
    );
    expect(sentTo(annaPhone).length).toBe(before.anna);
    const mails = t.mailer.outbox.slice(before.mail).map((m) => m.to);
    expect(mails).toContain(ben.email);
    expect(mails).not.toContain(anna.email);
    // Still in Anna's bell.
    expect((await latestNotification(anna, 'activity_changed'))?.delivery).toEqual({
      email: false,
      push: false,
    });
    const toBen = lastTo(benPhone);
    expect(toBen.headers.Urgency).toBe('high');
    expect(toBen.message).toMatchObject({
      title: 'Ändring i planen',
      body: 'Lunch at Sjökrogen har ändrats.',
      url: `/sv/trips/${tripId}?focus=${activityId}`,
      tag: `plan-${tripId}`,
      urgent: true,
    });
    await setPrefs(anna, { quietHours: { on: false, from: '22:00', to: '07:00' } });
  });

  it('holds the ordinary in quiet hours, not safety or a step in the next 12 hours', async () => {
    const quietPhone = phone('anna-utc', 'UTC');
    await turnOn(anna, quietPhone);
    const clock = (h: number) => new Date(Date.now() + h * 3600_000).toISOString().slice(11, 16);
    await setPrefs(anna, { quietHours: { on: true, from: clock(-2), to: clock(2) } });

    // Starts before the quiet hours end (in two hours) plus an hour: it may wake the phone.
    const soon = await t.ok(
      'saveActivity',
      lunch(tripId, { startAt: hoursFromNow(1.5), choiceDeadline: hoursFromNow(1) }),
      owner.session,
    );
    const count = () => sentTo(quietPhone).length;

    // An organizer's nudge is ordinary: it waits in the bell during quiet hours.
    let before = count();
    await notify(t.server.parse, t.deps, {
      users: [t.server.parse.User.createWithoutData(anna.id)],
      kind: 'nudge',
      payload: { organizer: 'Olivia', action: 'RSVP', tripId },
    });
    expect(count()).toBe(before);
    expect((await latestNotification(anna, 'nudge'))?.delivery).toMatchObject({ push: false });

    before = count();
    await t.ok(
      'saveActivity',
      lunch(tripId, {
        activityId: soon.activityId,
        startAt: hoursFromNow(2),
        choiceDeadline: hoursFromNow(1),
      }),
      owner.session,
    );
    expect(count()).toBe(before + 1);
    expect(lastTo(quietPhone).headers.Urgency).toBe('high');

    before = count();
    const { checkId } = await t.ok('startSafetyCheck', { tripId }, owner.session);
    expect(count()).toBe(before + 1);
    await t.ok('closeSafetyCheck', { checkId }, owner.session);

    await setPrefs(anna, { quietHours: { on: false, from: '22:00', to: '07:00' } });
    await t.ok('deletePushSubscription', { endpoint: quietPhone.endpoint }, anna.session);
  });

  it('forgets a phone its push service says is gone', async () => {
    const old = phone('ben-old');
    await turnOn(ben, old);
    answers.set(old.endpoint, 410);
    await notify(t.server.parse, t.deps, {
      users: [t.server.parse.User.createWithoutData(ben.id)],
      kind: 'safety_check',
      payload: { name: 'Olivia', tripId },
    });
    expect(sentTo(old).length).toBe(1);
    expect(await rows({ endpoint: old.endpoint })).toHaveLength(0);
    expect(await rows({ endpoint: benPhone.endpoint })).toHaveLength(1);
  });
});

describe('the sign-in', () => {
  it('ends a phone’s notifications at sign-out, everywhere, and at the session’s end', async () => {
    const cleoPhone = await t.signIn('cleo');
    const cleoLaptop = await t.signIn('cleo');
    const onPhone = phone('cleo-phone');
    const onLaptop = phone('cleo-laptop');
    await turnOn(cleoPhone, onPhone);
    await turnOn(cleoLaptop, onLaptop);

    // Signing out on the laptop ends the laptop's at once, not the phone's.
    expect((await t.api('POST', '/logout', { session: cleoLaptop.session })).status).toBe(200);
    expect(await rows({ endpoint: onLaptop.endpoint })).toHaveLength(0);
    expect(await rows({ endpoint: onPhone.endpoint })).toHaveLength(1);

    // A session past its end is not sent to, and its phone is forgotten.
    await mongo
      .db()
      .collection('_Session')
      .updateOne({ _session_token: cleoPhone.session }, { $set: { expiresAt: new Date(0) } });
    const before = sentTo(onPhone).length;
    await notify(t.server.parse, t.deps, {
      users: [t.server.parse.User.createWithoutData(cleoPhone.id)],
      kind: 'safety_check',
      payload: { name: 'Olivia', tripId },
    });
    expect(sentTo(onPhone).length).toBe(before);
    expect(await rows({ endpoint: onPhone.endpoint })).toHaveLength(0);

    // Everywhere: every phone of the account.
    const dina = await t.signIn('dina');
    const dinaAgain = await t.signIn('dina');
    await turnOn(dina, phone('dina-1'));
    await turnOn(dinaAgain, phone('dina-2'));
    await t.ok('endAllSessions', {}, dina.session);
    expect(await rows({ _p_user: `_User$${dina.id}` })).toHaveLength(0);

    // The 30-day end.
    const emil = await t.signIn('emil');
    await turnOn(emil, phone('emil-1'));
    await mongo
      .db()
      .collection('_Session')
      .updateOne(
        { _session_token: emil.session },
        { $set: { _created_at: new Date(Date.now() - 31 * 24 * 3600_000) } },
      );
    await expireOldSessions(t.server.parse, t.deps);
    expect(await rows({ _p_user: `_User$${emil.id}` })).toHaveLength(0);
  });

  it('gives a phone to whoever turns it on, ten per account, and deletes only one’s own', async () => {
    const shared = phone('shared');
    await turnOn(anna, shared);
    await turnOn(ben, shared);
    const [row] = await rows({ endpoint: shared.endpoint });
    expect(row?._p_user).toBe(`_User$${ben.id}`);

    expect(
      (await t.ok('deletePushSubscription', { endpoint: shared.endpoint }, anna.session)).deleted,
    ).toBe(0);
    for (let i = 0; i < 11; i++) await turnOn(ben, phone(`ben-${i}`));
    expect(await rows({ _p_user: `_User$${ben.id}` })).toHaveLength(10);
  });

  it('sends a test to this phone only, in the member’s language', async () => {
    const mine = phone('ben-test');
    await turnOn(ben, mine);
    const before = sent.length;
    expect((await t.ok('testPush', { endpoint: mine.endpoint }, ben.session)).sent).toBe(true);
    expect(sent.length).toBe(before + 1);
    expect(lastTo(mine).message).toMatchObject({
      title: 'Aviseringarna är på',
      url: '/sv/profile/notifications',
      lang: 'sv',
    });
    expect((await t.ok('testPush', { endpoint: annaPhone.endpoint }, ben.session)).sent).toBe(
      false,
    );
    expect(sent.length).toBe(before + 1);
  });
});

describe('not too many on the phone (D7–D10)', () => {
  let fia: TestUser;
  const fiaPhone = phone('fia');
  beforeAll(async () => {
    fia = await t.signIn('fia');
    await turnOn(fia, fiaPhone);
    await setPrefs(fia, { quietHours: { on: false, from: '22:00', to: '07:00' } });
  });
  const ping = (kind: NotifyInput['kind'], payload: Record<string, string> = {}, extra = {}) =>
    notify(t.server.parse, t.deps, {
      users: [t.server.parse.User.createWithoutData(fia.id)],
      kind,
      payload: { tripId, ...payload },
      ...extra,
    });
  const notifications = () => mongo.db().collection('Notification');
  const history = () => notifications().deleteMany({ _p_user: `_User$${fia.id}` });
  /** A phone notification Fia got some minutes ago, as notify records it. */
  const pastPush = (minutesAgo: number, kind: string, delivery: Record<string, unknown> = {}) => {
    const at = new Date(Date.now() - minutesAgo * 60_000);
    return notifications().insertOne({
      _id: crypto.randomBytes(5).toString('hex') as never,
      _p_user: `_User$${fia.id}`,
      kind,
      payload: {},
      delivery: { email: false, push: true, urgent: false, ...delivery },
      _created_at: at,
      _updated_at: at,
      _rperm: [fia.id],
      _wperm: [],
    });
  };
  const count = () => sentTo(fiaPhone).length;

  it('sends far-off plan changes and organizers’ paperwork by email and the bell only', async () => {
    await history();
    const before = count();
    await ping('activity_changed', { activity: 'Lunch', activityId: 'A1' });
    await ping('consent_withdrawn', { name: 'Ben', trip: 'Kick-off' });
    await ping('invite_needs_approval', { name: 'Ben', trip: 'Kick-off' });
    await ping(
      'partner_status',
      { partner: 'Krogen', activity: 'Lunch', status: 'on_time', activityId: 'A1' },
      { urgent: true },
    );
    expect(count()).toBe(before);
    expect((await latestNotification(fia, 'activity_changed'))?.delivery).toMatchObject({
      push: false,
    });
    // The same change this afternoon rings, and is recorded for the limits.
    await ping('activity_changed', { activity: 'Lunch', activityId: 'A1' }, { urgent: true });
    expect(count()).toBe(before + 1);
    expect((await latestNotification(fia, 'activity_changed'))?.delivery).toEqual({
      email: false,
      push: true,
      urgent: true,
      budget: 'general',
      tag: `plan-${tripId}`,
    });
  });

  it('rings once per conversation every 10 minutes; the rest waits in the bell', async () => {
    await history();
    const chat = { name: 'Olivia', side: 'member', memberId: 'M1' };
    await pastPush(5, 'chat_private', { tag: `chat-o-${tripId}-M1` });
    const before = count();
    await ping('chat_private', chat);
    expect(count()).toBe(before);
    expect((await latestNotification(fia, 'chat_private'))?.delivery).toMatchObject({
      push: false,
    });
    await history();
    await pastPush(11, 'chat_private', { tag: `chat-o-${tripId}-M1` });
    await ping('chat_private', chat);
    expect(count()).toBe(before + 1);
  });

  it('keeps 2 minutes between ordinary ones and at most 6 a day; urgent news and safety pass', async () => {
    await history();
    await pastPush(1, 'nudge');
    let before = count();
    await ping('nudge', { organizer: 'Olivia', action: 'RSVP' });
    expect(count()).toBe(before);
    await ping('activity_cancelled', { activity: 'Boat home' }, { urgent: true });
    expect(count()).toBe(before + 1);

    await history();
    for (const minutes of [30, 90, 200, 400, 700, 1000]) await pastPush(minutes, 'nudge');
    before = count();
    await ping('action_reminder', { action: 'RSVP' });
    expect(count()).toBe(before);
    await ping('safety_check', { name: 'Olivia', checkId: 'C9' });
    expect(count()).toBe(before + 1);

    await history();
    for (const minutes of [90, 200, 400, 700, 1000]) await pastPush(minutes, 'nudge');
    before = count();
    await ping('action_reminder', { action: 'RSVP' });
    expect(count()).toBe(before + 1);
  });
});

describe('the review of 2026-12-26', () => {
  let gus: TestUser;
  const gusPhone = phone('gus', 'UTC');
  beforeAll(async () => {
    gus = await t.signIn('gus');
    await turnOn(gus, gusPhone);
  });
  const count = () => sentTo(gusPhone).length;
  const clock = (h: number) => new Date(Date.now() + h * 3600_000).toISOString().slice(11, 16);
  const toGus = (kind: NotifyInput['kind'], payload: Record<string, string>, extra = {}) =>
    notify(t.server.parse, t.deps, {
      users: [t.server.parse.User.createWithoutData(gus.id)],
      kind,
      payload: { tripId, ...payload },
      ...extra,
    });

  it('tells phones when a step this evening is deleted', async () => {
    const { activityId } = await t.ok(
      'saveActivity',
      lunch(tripId, { startAt: hoursFromNow(2), choiceDeadline: hoursFromNow(1) }),
      owner.session,
    );
    const before = sentTo(annaPhone).length;
    await t.ok('deleteActivity', { activityId }, owner.session);
    expect(sentTo(annaPhone).length).toBe(before + 1);
    expect(lastTo(annaPhone).headers.Urgency).toBe('high');
    expect(lastTo(annaPhone).message.title).toBe('Cancelled');
  });

  it('tells only those an opt-in step concerns: not who said no', async () => {
    const { activityId } = await t.ok(
      'saveActivity',
      lunch(tripId, {
        participation: 'opt_in',
        startAt: hoursFromNow(30),
        choiceDeadline: hoursFromNow(20),
      }),
      owner.session,
    );
    const rsvp = (
      await t.api(
        'GET',
        `/classes/Action${where({ activity: ptr('Activity', activityId), moduleKey: 'rsvp' })}`,
        { master: true },
      )
    ).body.results[0].objectId as string;
    await t.ok('completeAction', { actionId: rsvp, value: { answer: 'no' } }, anna.session);
    const changes = async (user: TestUser) =>
      mongo
        .db()
        .collection('Notification')
        .countDocuments({
          _p_user: `_User$${user.id}`,
          kind: 'activity_changed',
          'payload.activityId': activityId,
        });
    await t.ok(
      'saveActivity',
      lunch(tripId, {
        activityId,
        participation: 'opt_in',
        startAt: hoursFromNow(31),
        choiceDeadline: hoursFromNow(20),
      }),
      owner.session,
    );
    expect(await changes(anna)).toBe(0);
    expect(await changes(ben)).toBe(1);
  });

  it('at night wakes the phone only for a step before the quiet hours end', async () => {
    // Quiet for two more hours on Gus's phone (UTC).
    await setPrefs(gus, { quietHours: { on: true, from: clock(-2), to: clock(2) } });
    let before = count();
    // A step in five hours: urgent, but seen in the morning.
    await toGus(
      'activity_changed',
      { activity: 'Breakfast', activityId: 'B1' },
      { urgent: true, startsAt: new Date(hoursFromNow(5)) },
    );
    expect(count()).toBe(before);
    // A step in two and a half hours: before the quiet end plus an hour, so it wakes.
    before = count();
    await toGus(
      'activity_cancelled',
      { activity: 'Early bus' },
      { urgent: true, startsAt: new Date(hoursFromNow(2.5)) },
    );
    expect(count()).toBe(before + 1);
    // Someone sharing their location is ordinary: it waits for the morning.
    before = count();
    await toGus('location_shared', { name: 'Ben', shareId: 'S1' });
    expect(count()).toBe(before);
    // A safety check never waits.
    await toGus('safety_check', { name: 'Olivia', checkId: 'C2' });
    expect(count()).toBe(before + 1);
    await setPrefs(gus, { quietHours: { on: false, from: '22:00', to: '07:00' } });
  });

  it('groups a burst of plan changes per trip and meal reports per meal', () => {
    expect(pushTag('activity_changed', { tripId: 'T', activityId: 'A' })).toBe('plan-T');
    expect(pushTag('activity_cancelled', { tripId: 'T' })).toBe('plan-T');
    expect(pushTag('meal_issue', { tripId: 'T', activityId: 'M' })).toBe('meal-M');
    expect(pushTag('partner_status', { tripId: 'T', activityId: 'A' })).toBe('step-A');
  });

  it('refuses a key pair that would make every send fail', () => {
    const base = { NODE_ENV: 'test', LOG_LEVEL: 'silent' } as NodeJS.ProcessEnv;
    const ecdh = crypto.createECDH('prime256v1');
    ecdh.generateKeys();
    const pub = ecdh.getPublicKey().toString('base64url');
    const priv = ecdh.getPrivateKey().toString('base64url');
    expect(() =>
      loadConfig({ ...base, VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv }),
    ).not.toThrow();
    expect(() =>
      loadConfig({ ...base, VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: `${priv}\n` }),
    ).toThrow(/base64url/);
    const other = crypto.createECDH('prime256v1');
    other.generateKeys();
    expect(() =>
      loadConfig({
        ...base,
        VAPID_PUBLIC_KEY: other.getPublicKey().toString('base64url'),
        VAPID_PRIVATE_KEY: priv,
      }),
    ).toThrow(/does not belong/);
  });
});
