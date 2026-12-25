import { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyDeadlineFallbacks, type JobContext } from '../src/worker/jobs';
import {
  expectForbidden,
  expectReason,
  lunch,
  ptr,
  sampleTrip,
  startTestServer,
  where,
  type TestServer,
  type TestUser,
} from './harness';

/**
 * Day of: help requests with shared locations (only the member, organizers
 * and group guides read them), place search for the map, ride sharing on a
 * transport leg, and default choices given when choices close.
 */
let t: TestServer;
let mongo: MongoClient;
let jobs: JobContext;
let owner: TestUser;
let guide: TestUser;
let anna: TestUser;
let ben: TestUser;
let cleo: TestUser;
let outsider: TestUser;
let tripId: string;
let annaRow: string;
let benRow: string;
let cleoRow: string;

const hours = (n: number) => new Date(Date.now() + n * 3600_000);
const geocoderCalls: URL[] = [];
const routerCalls: URL[] = [];

/** A pretend OSRM: no footpath to the island (59.29, 18.92), roads everywhere. */
function router(url: URL) {
  routerCalls.push(url);
  const [, profile, coords] = url.pathname.split('/');
  const [a, b] = coords!.split(';').map((c) => c.split(',').map(Number) as [number, number]);
  if (profile === 'foot' && b![1] < 59.3) return Response.json({ code: 'NoRoute' });
  const bend: [number, number] = [(a![0] + b![0]) / 2, Math.max(a![1], b![1]) + 0.01];
  return Response.json({
    code: 'Ok',
    routes: [{ distance: 1200, geometry: { coordinates: [a, bend, b] } }],
  });
}

beforeAll(async () => {
  t = await startTestServer({
    env: {
      GEOCODER_URL: 'https://geocoder.test/api',
      ROUTER_URL: 'https://router.test/{profile}/{coordinates}',
    },
    fetch: async (input) => {
      const url = new URL(String(input));
      if (url.hostname === 'router.test') return router(url);
      geocoderCalls.push(url);
      return Response.json({
        type: 'FeatureCollection',
        features: [
          {
            geometry: { type: 'Point', coordinates: [18.0717, 59.3251] },
            properties: { name: 'Stockholm Central', city: 'Stockholm', country: 'Sweden' },
          },
          { geometry: { coordinates: [500, 500] }, properties: { name: 'Nowhere' } },
          { nonsense: true },
        ],
      });
    },
  });
  mongo = new MongoClient(t.databaseUri);
  await mongo.connect();
  jobs = { Parse: t.server.parse, db: mongo.db(), deps: t.deps };
  [owner, guide, anna, ben, cleo, outsider] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('gustav'),
    t.signIn('anna'),
    t.signIn('ben'),
    t.signIn('cleo'),
    t.signIn('oscar'),
  ]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  await t.join(tripId, owner, guide, 'helper');
  annaRow = await t.join(tripId, owner, anna);
  benRow = await t.join(tripId, owner, ben);
  cleoRow = await t.join(tripId, owner, cleo);
});
afterAll(async () => {
  await mongo?.close();
  await t?.close();
});

const notificationsOf = async (user: TestUser, kind: string) =>
  (await t.api('GET', `/classes/Notification${where({ kind })}`, { session: user.session })).body
    .results as { payload: Record<string, unknown> }[];

describe('group guides', () => {
  it('can be invited as a role of their own', async () => {
    const rows = await t.api('GET', `/classes/TripMember${where({ trip: ptr('Trip', tripId) })}`, {
      session: guide.session,
    });
    const roles = rows.body.results.map((r: { role: string }) => r.role).sort();
    expect(roles).toEqual(['helper', 'member', 'member', 'member', 'owner']);
  });
});

describe('help requests', () => {
  let requestId: string;
  const here = { lat: 59.3293, lng: 18.0686, accuracy: 25 };

  it('reach the organizers and the guides, in the app and by email', async () => {
    const before = t.mailer.outbox.length;
    const res = await t.ok(
      'askForHelp',
      { tripId, kind: 'lost', message: 'Near a red kiosk', location: here, shareMinutes: 30 },
      anna.session,
    );
    requestId = res.requestId;
    expect(Date.parse(res.sharingUntil.iso ?? res.sharingUntil)).toBeGreaterThan(Date.now());
    for (const user of [owner, guide]) {
      expect(await notificationsOf(user, 'help_requested')).toEqual([
        expect.objectContaining({
          payload: expect.objectContaining({ name: 'Anna', helpKind: 'lost', requestId }),
        }),
      ]);
    }
    const mails = t.mailer.outbox.slice(before);
    expect(mails.map((m) => m.to).sort()).toEqual(['gustav@example.test', 'olivia@example.test']);
    expect(mails[0]!.subject).toContain('Anna needs help');
    expect(mails[0]!.text).toContain(`/map?help=${requestId}`);
    expect(await notificationsOf(ben, 'help_requested')).toEqual([]);
  });

  it('are readable by the member, organizers and guides, and no one else', async () => {
    for (const user of [anna, owner, guide]) {
      const res = await t.api('GET', `/classes/HelpRequest/${requestId}`, {
        session: user.session,
      });
      expect(res.status, user.email).toBe(200);
      expect(res.body.location).toMatchObject({ lat: here.lat, lng: here.lng });
    }
    for (const user of [ben, outsider]) {
      expectForbidden(
        await t.api('GET', `/classes/HelpRequest/${requestId}`, { session: user.session }),
        user.email,
      );
      const list = await t.api('GET', `/classes/HelpRequest`, { session: user.session });
      expect(list.body.results ?? []).toEqual([]);
    }
  });

  it('cannot be written directly', async () => {
    expectForbidden(
      await t.api('PUT', `/classes/HelpRequest/${requestId}`, {
        session: anna.session,
        body: { status: 'resolved' },
      }),
    );
    expectForbidden(
      await t.api('POST', `/classes/HelpRequest`, {
        session: anna.session,
        body: { trip: ptr('Trip', tripId), kind: 'lost' },
      }),
    );
  });

  it('take location updates only from the member, at most every 15 seconds', async () => {
    const moved = { lat: 59.33, lng: 18.07 };
    // The first position was stored just now: a quick second one is skipped.
    expect(
      (await t.ok('updateHelpLocation', { requestId, location: moved }, anna.session)).stored,
    ).toBe(false);
    expect(
      (await t.call('updateHelpLocation', { requestId, location: moved }, guide.session)).code,
    ).toBe(119);
    expect(
      (await t.call('updateHelpLocation', { requestId, location: moved }, ben.session)).status,
    ).toBe(400);
  });

  it('stop showing the location once the member stops sharing', async () => {
    await t.ok('stopSharingLocation', { requestId }, anna.session);
    const res = await t.api('GET', `/classes/HelpRequest/${requestId}`, {
      session: guide.session,
    });
    expect(res.body.location).toBeUndefined();
    expect(res.body.status).toBe('open');
    expectReason(
      await t.call('updateHelpLocation', { requestId, location: here }, anna.session),
      'SHARING_ENDED',
    );
  });

  it('are closed by a guide, not by another member', async () => {
    expect((await t.call('resolveHelpRequest', { requestId }, ben.session)).status).toBe(400);
    await t.ok('resolveHelpRequest', { requestId }, guide.session);
    const res = await t.api('GET', `/classes/HelpRequest/${requestId}`, {
      session: anna.session,
    });
    expect(res.body).toMatchObject({
      status: 'resolved',
      resolvedBy: { objectId: expect.any(String) },
    });
  });

  it('about a ticket point at the leg, and asking again updates the open one', async () => {
    const { activityId } = await t.ok(
      'saveActivity',
      {
        tripId,
        type: 'transport',
        title: { default: 'Train to Gothenburg' },
        startAt: hours(30).toISOString(),
        config: { mode: 'train', travel: { group: false, own: true } },
      },
      owner.session,
    );
    const first = await t.ok(
      'askForHelp',
      { tripId, kind: 'ticket', activityId, message: 'Which train?' },
      ben.session,
    );
    const again = await t.ok(
      'askForHelp',
      { tripId, kind: 'ticket', activityId, phone: '+46 70 123 45 67' },
      ben.session,
    );
    expect(again.requestId).toBe(first.requestId);
    const res = await t.api('GET', `/classes/HelpRequest/${first.requestId}`, {
      session: owner.session,
    });
    expect(res.body).toMatchObject({
      kind: 'ticket',
      activity: { objectId: activityId },
      message: 'Which train?',
      phone: '+46 70 123 45 67',
    });
    expect(res.body.location).toBeUndefined();
    // Only one notification per request, not per update.
    const notes = await notificationsOf(owner, 'help_requested');
    expect(notes.filter((n) => n.payload.requestId === first.requestId)).toHaveLength(1);
  });

  it('are refused for trips the member is not on', async () => {
    // Someone outside the trip gets the same answer as for a trip that does not exist.
    expect(
      (await t.call('askForHelp', { tripId, kind: 'lost', location: here }, outsider.session)).code,
    ).toBe(101);
  });
});

describe('place search', () => {
  it('asks the geocoder from the server and keeps only usable places', async () => {
    const res = await t.ok(
      'searchPlaces',
      { tripId, query: 'Centralen', near: { lat: 59.3, lng: 18.1 }, locale: 'en' },
      owner.session,
    );
    expect(res).toEqual({
      available: true,
      places: [
        {
          name: 'Stockholm Central',
          address: 'Stockholm, Sweden',
          geo: { lat: 59.3251, lng: 18.0717 },
        },
      ],
    });
    const url = geocoderCalls.at(-1)!;
    expect(url.origin + url.pathname).toBe('https://geocoder.test/api');
    expect(url.searchParams.get('q')).toBe('Centralen');
    expect(url.searchParams.get('lat')).toBe('59.3000');
    expect(url.searchParams.get('lang')).toBe('en');
  });

  it('is for organizers only', async () => {
    expect((await t.call('searchPlaces', { tripId, query: 'Centralen' }, anna.session)).code).toBe(
      119,
    );
    expect((await t.call('searchPlaces', { tripId, query: 'Centralen' }, guide.session)).code).toBe(
      119,
    );
  });
});

describe('ride sharing', () => {
  let legId: string;
  const travel = (session: string, value: Record<string, unknown>) =>
    t.call('saveChoice', { activityId: legId, value }, session);

  beforeAll(async () => {
    legId = (
      await t.ok(
        'saveActivity',
        {
          tripId,
          type: 'transport',
          title: { default: 'To the archipelago' },
          startAt: hours(48).toISOString(),
          choiceDeadline: hours(24).toISOString(),
          location: { name: 'Office', geo: { lat: 59.33, lng: 18.06 } },
          config: {
            mode: 'bus',
            from: { name: 'Office', geo: { lat: 59.33, lng: 18.06 } },
            to: { name: 'Pier', geo: { lat: 59.29, lng: 18.92 } },
            travel: { group: true, rideshare: true, defaultWay: 'group' },
          },
        },
        owner.session,
      )
    ).activityId;
  });

  it('asks members how they travel, with the bus as the default', async () => {
    const actions = await t.api(
      'GET',
      `/classes/Action${where({ activity: ptr('Activity', legId) })}`,
      { session: anna.session },
    );
    expect(actions.body.results).toEqual([
      expect.objectContaining({
        kind: 'choose',
        moduleKey: 'travel',
        fallback: { type: 'default', defaultValue: { way: 'group' } },
      }),
    ]);
  });

  it('fills a car up to the seats its driver offers', async () => {
    expect(
      (await travel(anna.session, { way: 'rideshare', drive: { seats: 1, from: 'Slussen' } }))
        .status,
    ).toBe(200);
    expect((await travel(ben.session, { way: 'rideshare', rideWith: annaRow })).status).toBe(200);
    expectReason(await travel(cleo.session, { way: 'rideshare', rideWith: annaRow }), 'FULL');
    expect((await travel(cleo.session, { way: 'rideshare', rideWith: cleoRow })).error).toBe(
      'You cannot ride in your own car.',
    );
    expect((await travel(cleo.session, { way: 'rideshare' })).status).toBe(200);
  });

  it('refuses a way the leg does not offer', async () => {
    expect((await travel(cleo.session, { way: 'own' })).status).toBe(400);
  });

  it('shows the cars to everyone, and who rides in them only to those inside and guides', async () => {
    const asCleo = await t.ok('rideBoard', { activityId: legId }, cleo.session);
    expect(asCleo).toEqual({
      cars: [
        {
          driverId: annaRow,
          name: 'Anna',
          seats: 1,
          taken: 1,
          from: 'Slussen',
          mine: false,
        },
      ],
      looking: 1,
      counts: { group: 0, rideshare: 3, own: 0 },
    });
    const asBen = await t.ok('rideBoard', { activityId: legId }, ben.session);
    expect(asBen.cars[0].riders).toEqual(['Ben']);
    expect(asBen.lookingNames).toBeUndefined();
    const asAnna = await t.ok('rideBoard', { activityId: legId }, anna.session);
    expect(asAnna.cars[0]).toMatchObject({ mine: true, riders: ['Ben'] });
    expect(asAnna.lookingNames).toEqual(['Cleo']);
    const asGuide = await t.ok('rideBoard', { activityId: legId }, guide.session);
    expect(asGuide.cars[0].riders).toEqual(['Ben']);
    expect(asGuide.lookingNames).toEqual(['Cleo']);
    expect((await t.call('rideBoard', { activityId: legId }, outsider.session)).code).toBe(101);
  });

  it('lets passengers go, and tells them, when the driver stops driving', async () => {
    await travel(anna.session, { way: 'group' });
    const choices = await t.api(
      'GET',
      `/classes/Choice${where({ activity: ptr('Activity', legId), tripMember: ptr('TripMember', benRow) })}`,
      { master: true },
    );
    expect(choices.body.results).toEqual([]);
    expect(await notificationsOf(ben, 'ride_changed')).toEqual([
      expect.objectContaining({ payload: expect.objectContaining({ driver: 'Anna' }) }),
    ]);
    expect(t.mailer.outbox.at(-1)).toMatchObject({ to: 'ben@example.test' });
  });

  it('asks again when the organizer stops offering a way', async () => {
    await t.ok(
      'saveActivity',
      {
        tripId,
        activityId: legId,
        type: 'transport',
        title: { default: 'To the archipelago' },
        startAt: hours(48).toISOString(),
        choiceDeadline: hours(24).toISOString(),
        config: { mode: 'bus', travel: { group: true, own: true, defaultWay: 'group' } },
      },
      owner.session,
    );
    const left = await t.api(
      'GET',
      `/classes/Choice${where({ activity: ptr('Activity', legId) })}`,
      { master: true },
    );
    expect(left.body.results.map((c: { value: unknown }) => c.value)).toEqual([{ way: 'group' }]);
    const toCleo = t.mailer.outbox.filter((m) => m.to === 'cleo@example.test');
    expect(toCleo.map((m) => m.subject)).toContain(
      'Archipelago kick-off: choose how you travel again',
    );
  });
});

describe('default choices', () => {
  it('give members who did not choose the default dish and way when choices close', async () => {
    const meal = await t.ok(
      'saveActivity',
      lunch(tripId, {
        startAt: hours(10).toISOString(),
        choiceDeadline: hours(2).toISOString(),
        config: {
          ...lunch(tripId).config,
          defaultChoice: { dishes: { main: 'veg' }, alcohol: 'no' },
        },
      }),
      owner.session,
    );
    await t.ok(
      'saveChoice',
      { activityId: meal.activityId, value: { dishes: { main: 'cod' }, alcohol: 'yes' } },
      anna.session,
    );
    await applyDeadlineFallbacks(jobs, hours(3));

    const choices = await t.api(
      'GET',
      `/classes/Choice${where({ activity: ptr('Activity', meal.activityId) })}`,
      { master: true },
    );
    const byMember = Object.fromEntries(
      choices.body.results.map((c: { tripMember: { objectId: string }; value: unknown }) => [
        c.tripMember.objectId,
        c.value,
      ]),
    );
    expect(byMember[annaRow]).toEqual({ dishes: { main: 'cod' }, alcohol: 'yes' });
    expect(byMember[benRow]).toEqual({ dishes: { main: 'veg' }, alcohol: 'no' });
    expect(byMember[cleoRow]).toEqual({ dishes: { main: 'veg' }, alcohol: 'no' });

    // Each member reads their own default, marked as such, and nobody else's.
    const mine = await t.api(
      'GET',
      `/classes/ActionResponse${where({ subject: ptr('TripMember', benRow) })}`,
      { session: ben.session },
    );
    expect(mine.body.results).toEqual(
      expect.arrayContaining([expect.objectContaining({ status: 'defaulted' })]),
    );
    const others = await t.api(
      'GET',
      `/classes/Choice${where({ activity: ptr('Activity', meal.activityId) })}`,
      { session: ben.session },
    );
    expect(others.body.results).toHaveLength(1);

    // Running the job again changes nothing.
    await applyDeadlineFallbacks(jobs, hours(4));
    const again = await t.api(
      'GET',
      `/classes/Choice${where({ activity: ptr('Activity', meal.activityId) })}`,
      { master: true },
    );
    expect(again.body.results).toHaveLength(choices.body.results.length);
  });

  it('skips a default the menu no longer offers', async () => {
    const meal = await t.ok(
      'saveActivity',
      lunch(tripId, {
        startAt: hours(10).toISOString(),
        choiceDeadline: hours(2).toISOString(),
      }),
      owner.session,
    );
    // Stored behind the editor's back: the job checks the default against the menu again.
    const actions = await t.api(
      'GET',
      `/classes/Action${where({ activity: ptr('Activity', meal.activityId) })}`,
      { master: true },
    );
    await t.api('PUT', `/classes/Action/${actions.body.results[0].objectId}`, {
      master: true,
      body: { fallback: { type: 'default', defaultValue: { dishes: { main: 'steak' } } } },
    });
    await applyDeadlineFallbacks(jobs, hours(3));
    const choices = await t.api(
      'GET',
      `/classes/Choice${where({ activity: ptr('Activity', meal.activityId) })}`,
      { master: true },
    );
    expect(choices.body.results).toEqual([]);
  });

  it('refuses a default that is not on the menu when saving', async () => {
    const res = await t.call(
      'saveActivity',
      lunch(tripId, {
        startAt: hours(10).toISOString(),
        config: { ...lunch(tripId).config, defaultChoice: { dishes: { main: 'steak' } } },
      }),
      owner.session,
    );
    expect(res.status).toBe(400);
  });
});

describe('trip routes', () => {
  const office = { lat: 59.33, lng: 18.06 };
  const museum = { lat: 59.33, lng: 18.09 };
  const island = { lat: 59.29, lng: 18.92 };
  const across = { lat: 59.295, lng: 18.08 };

  // Only legs between the trip's own places are routed (security-review-2.md, S29).
  beforeAll(async () => {
    for (const [i, geo] of [office, museum, island, across].entries()) {
      await t.ok(
        'saveActivity',
        lunch(tripId, {
          title: { default: `Stop ${i}` },
          location: { name: `Stop ${i}`, address: 'Street 1', geo },
        }),
        owner.session,
      );
    }
  });

  it('route only legs between places of the trip', async () => {
    const before = routerCalls.length;
    const res = await t.ok(
      'tripRoutes',
      { tripId, legs: [{ from: office, to: { lat: 48.85, lng: 2.35 }, by: 'drive' }] },
      anna.session,
    );
    expect(res.legs[0].points).toBeNull();
    expect(routerCalls.length).toBe(before);
  });

  it('follow the streets for a walk, and the roads when there is no footpath', async () => {
    const res = await t.ok(
      'tripRoutes',
      {
        tripId,
        legs: [
          { from: office, to: museum, by: 'walk' },
          // Across the water, 4 km: no footpath, so by road.
          { from: office, to: across, by: 'walk' },
          // Too far to walk: by road straight away.
          { from: museum, to: island, by: 'walk' },
        ],
      },
      anna.session,
    );
    expect(res.legs[0]).toEqual({
      by: 'walk',
      points: [
        [18.06, 59.33],
        [18.075, 59.34],
        [18.09, 59.33],
      ],
    });
    expect(res.legs[1].points).toHaveLength(3);
    expect(res.legs[2].points).toHaveLength(3);
    const profiles = routerCalls.map((u) => u.pathname.split('/')[1]).sort();
    expect(profiles).toEqual(['car', 'car', 'foot', 'foot']);
  });

  it('come from the cache the second time', async () => {
    const before = routerCalls.length;
    await t.ok(
      'tripRoutes',
      { tripId, legs: [{ from: office, to: museum, by: 'walk' }] },
      ben.session,
    );
    expect(routerCalls.length).toBe(before);
    const cached = await t.api('GET', '/classes/RouteCache', { master: true });
    expect(cached.body.results.length).toBeGreaterThanOrEqual(2);
    // Members cannot read the cache.
    expectForbidden(await t.api('GET', '/classes/RouteCache', { session: anna.session }));
  });

  it('leave trains, flights and next-door places for the map to draw as a curve', async () => {
    const before = routerCalls.length;
    const res = await t.ok(
      'tripRoutes',
      {
        tripId,
        legs: [
          { from: office, to: island, by: 'rail' },
          { from: office, to: island, by: 'air' },
          { from: office, to: { lat: 59.3301, lng: 18.0601 }, by: 'walk' },
        ],
      },
      anna.session,
    );
    expect(res.legs.map((l: { points: unknown }) => l.points)).toEqual([null, null, null]);
    expect(routerCalls.length).toBe(before);
  });

  it("are for the trip's members only", async () => {
    expect(
      (
        await t.call(
          'tripRoutes',
          { tripId, legs: [{ from: office, to: museum, by: 'walk' }] },
          outsider.session,
        )
      ).code,
    ).toBe(101);
  });
});
