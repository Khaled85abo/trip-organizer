import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { notify } from '../src/cloud/notify';
import { pushHostAllowed } from '../src/cloud/push/send';
import { expireOldSessions } from '../src/cloud/users/sessions';
import {
  expectReason,
  lunch,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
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
    });
    await t.ok('closeSafetyCheck', { checkId }, owner.session);
  });

  it('follows each member’s groups, for the phone and for email', async () => {
    const { activityId } = await t.ok(
      'saveActivity',
      lunch(tripId, { startAt: '2027-06-18T10:30:00.000Z' }),
      owner.session,
    );
    await setPrefs(anna, {
      quietHours: { on: false, from: '22:00', to: '07:00' },
      notify: { plan: { push: false, email: false } },
    });
    const before = { anna: sentTo(annaPhone).length, mail: t.mailer.outbox.length };
    await t.ok(
      'saveActivity',
      lunch(tripId, { activityId, startAt: '2027-06-18T11:30:00.000Z' }),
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
    expect(toBen.headers.Urgency).toBe('normal');
    expect(toBen.message).toMatchObject({
      title: 'Ändring i planen',
      body: 'Lunch at Sjökrogen har ändrats.',
      url: `/sv/trips/${tripId}?focus=${activityId}`,
      tag: `step-${activityId}`,
    });
    expect(toBen.message.urgent).toBeUndefined();
    await setPrefs(anna, { quietHours: { on: false, from: '22:00', to: '07:00' } });
  });

  it('holds the ordinary in quiet hours, not safety or a step in the next 12 hours', async () => {
    const quietPhone = phone('anna-utc', 'UTC');
    await turnOn(anna, quietPhone);
    const clock = (h: number) => new Date(Date.now() + h * 3600_000).toISOString().slice(11, 16);
    await setPrefs(anna, { quietHours: { on: true, from: clock(-2), to: clock(2) } });

    const later = await t.ok('saveActivity', lunch(tripId), owner.session);
    const soon = await t.ok(
      'saveActivity',
      lunch(tripId, { startAt: hoursFromNow(3), choiceDeadline: hoursFromNow(1) }),
      owner.session,
    );
    const count = () => sentTo(quietPhone).length;

    let before = count();
    await t.ok(
      'saveActivity',
      lunch(tripId, { activityId: later.activityId, startAt: '2027-06-19T10:30:00.000Z' }),
      owner.session,
    );
    expect(count()).toBe(before);
    expect((await latestNotification(anna, 'activity_changed'))?.delivery).toMatchObject({
      push: false,
    });

    before = count();
    await t.ok(
      'saveActivity',
      lunch(tripId, {
        activityId: soon.activityId,
        startAt: hoursFromNow(4),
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
