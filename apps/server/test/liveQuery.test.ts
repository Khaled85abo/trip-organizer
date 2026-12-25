import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LIVE_SOCKET_LIMITS } from '../src/http/liveSocket';
import { lunch, ptr, sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/**
 * LiveQuery takes only the subscriptions the web app makes, from members of
 * the trip, within limits per connection (docs/plans/security-review-2.md,
 * S23 and S24). Every save is matched against every subscription before ACLs
 * apply, so one costly subscription used to slow the server for everyone.
 */
type Message = Record<string, any>;

class Live {
  private readonly inbox: Message[] = [];
  private readonly waiting: { match: (m: Message) => boolean; resolve: (m: Message) => void }[] =
    [];
  readonly closed: Promise<number>;

  private constructor(readonly ws: WebSocket) {
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as Message;
      const i = this.waiting.findIndex((w) => w.match(message));
      if (i >= 0) this.waiting.splice(i, 1)[0]!.resolve(message);
      else this.inbox.push(message);
    });
    this.closed = new Promise((resolve) => ws.addEventListener('close', (e) => resolve(e.code)));
  }

  static async open(t: TestServer) {
    const ws = new WebSocket(t.server.serverURL.replace(/^http/, 'ws'));
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve);
      ws.addEventListener('error', reject);
    });
    const live = new Live(ws);
    live.send({ op: 'connect', applicationId: t.appId });
    await live.next((m) => m.op === 'connected');
    return live;
  }

  send(message: unknown) {
    this.ws.send(JSON.stringify(message));
  }

  next(match: (m: Message) => boolean, ms = 5000): Promise<Message> {
    const i = this.inbox.findIndex(match);
    if (i >= 0) return Promise.resolve(this.inbox.splice(i, 1)[0]!);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('No such LiveQuery message')), ms);
      this.waiting.push({
        match,
        resolve: (m) => {
          clearTimeout(timer);
          resolve(m);
        },
      });
    });
  }

  private requestId = 0;

  /** Subscribes and returns Parse's answer: `subscribed` or `error`. */
  subscribe(className: string, where: unknown, session?: string) {
    const requestId = ++this.requestId;
    this.send({
      op: 'subscribe',
      requestId,
      query: { className, where },
      ...(session ? { sessionToken: session } : {}),
    });
    return this.next(
      (m) => m.requestId === requestId && (m.op === 'subscribed' || m.op === 'error'),
    );
  }

  close() {
    this.ws.close();
  }
}

let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let outsider: TestUser;
let tripId: string;
let otherTripId: string;
const sockets: Live[] = [];
const open = async () => {
  const live = await Live.open(t);
  sockets.push(live);
  return live;
};

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna, outsider] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('anna'),
    t.signIn('otto'),
  ]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  otherTripId = (await t.ok('createTrip', sampleTrip, outsider.session)).tripId;
  await t.join(tripId, owner, anna);
});

afterAll(async () => {
  for (const s of sockets) s.close();
  await t?.close();
});

describe('what a subscription may ask for', () => {
  it('takes the web app’s own subscriptions, and they deliver events', async () => {
    const live = await open();
    const trip = ptr('Trip', tripId);
    expect((await live.subscribe('Activity', { trip }, anna.session)).op).toBe('subscribed');
    expect((await live.subscribe('Trip', { objectId: tripId }, anna.session)).op).toBe(
      'subscribed',
    );
    expect(
      (await live.subscribe('Notification', { user: ptr('_User', anna.id) }, anna.session)).op,
    ).toBe('subscribed');
    expect(
      (await live.subscribe('TripMember', { user: ptr('_User', anna.id) }, anna.session)).op,
    ).toBe('subscribed');

    await t.ok('saveActivity', lunch(tripId), owner.session);
    const event = await live.next((m) => m.op === 'create' && m.requestId === 1);
    expect(event.object.className).toBe('Activity');
  });

  it('refuses a `$regex`, extra conditions, and anything else', async () => {
    const live = await open();
    const trip = ptr('Trip', tripId);
    const refused = [
      await live.subscribe('Trip', { noSuchField: { $regex: '^(.|.|.)*\u0000N$' } }, anna.session),
      await live.subscribe('Activity', { trip: { $regex: 'x' } }, anna.session),
      await live.subscribe('Activity', { trip, type: 'meal' }, anna.session),
      await live.subscribe('Activity', { $or: [{ trip }] }, anna.session),
      await live.subscribe('Activity', { trip: { $not: { $regex: 'x' } } }, anna.session),
      await live.subscribe('Activity', {}, anna.session),
      await live.subscribe('Trip', { trip }, anna.session),
      await live.subscribe('Message', { user: ptr('_User', anna.id) }, anna.session),
    ];
    for (const answer of refused) expect(answer.op, JSON.stringify(answer)).toBe('error');
  });

  it('refuses `$regex` over REST too', async () => {
    const res = await t.api(
      'GET',
      `/classes/Activity?where=${encodeURIComponent(JSON.stringify({ 'title.default': { $regex: 'L' } }))}`,
      { session: anna.session },
    );
    expect(res.status).toBe(400);
  });

  it('needs a session, and a trip the caller belongs to', async () => {
    const live = await open();
    const noSession = await live.subscribe('Activity', { trip: ptr('Trip', tripId) });
    expect(noSession.op).toBe('error');
    const notMine = await live.subscribe(
      'Activity',
      { trip: ptr('Trip', tripId) },
      outsider.session,
    );
    expect(notMine.op).toBe('error');
    expect((await live.subscribe('Trip', { objectId: otherTripId }, anna.session)).op).toBe(
      'error',
    );
    expect(
      (await live.subscribe('Notification', { user: ptr('_User', owner.id) }, anna.session)).op,
    ).toBe('error');
  });
});

describe('limits per connection', () => {
  it('caps the subscriptions one connection holds', async () => {
    const live = await open();
    const where = { user: ptr('_User', anna.id) };
    for (let i = 0; i < LIVE_SOCKET_LIMITS.maxSubscriptions; i++) {
      expect((await live.subscribe('Notification', where, anna.session)).op).toBe('subscribed');
    }
    const over = await live.subscribe('Notification', where, anna.session);
    expect(over.op).toBe('error');
    expect(over.code).toBe(155);
    // Unsubscribing makes room again.
    live.send({ op: 'unsubscribe', requestId: 1 });
    await live.next((m) => m.op === 'unsubscribed' && m.requestId === 1);
    expect((await live.subscribe('Notification', where, anna.session)).op).toBe('subscribed');
  });

  it('closes a connection that sends an oversized message', async () => {
    const live = await open();
    live.send({
      op: 'subscribe',
      requestId: 1,
      padding: 'x'.repeat(LIVE_SOCKET_LIMITS.maxPayload),
    });
    expect(await live.closed).toBe(1009);
  });
});
