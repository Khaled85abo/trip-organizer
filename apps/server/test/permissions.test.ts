import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addTripMember } from '../src/cloud/trips/membership';
import {
  expectForbidden,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
} from './harness';

/**
 * Permission tests for every Phase 1 class (docs/08-privacy-and-security.md#authorization).
 * A failing test here blocks merging.
 */
let t: TestServer;
let owner: TestUser;
let member: TestUser;
let outsider: TestUser;
let tripId: string;
let ownerRow: string;
let memberRow: string;

async function membershipOf(user: TestUser, session = user.session) {
  const res = await t.api(
    'GET',
    `/classes/TripMember?where=${encodeURIComponent(JSON.stringify({ user: { __type: 'Pointer', className: '_User', objectId: user.id } }))}`,
    { session },
  );
  return res.body.results?.[0];
}

beforeAll(async () => {
  t = await startTestServer();
  [owner, member, outsider] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('mika'),
    t.signIn('oscar'),
  ]);
  const created = await t.api('POST', '/functions/createTrip', {
    session: owner.session,
    body: sampleTrip,
  });
  tripId = created.body.result.tripId;
  // Invitations arrive in Phase 2; until then members join through the same server-side helper.
  const Parse = t.server.parse;
  const trip = Parse.Object.extend('Trip').createWithoutData(tripId);
  const memberUser = Parse.User.createWithoutData(member.id) as InstanceType<typeof Parse.User>;
  await addTripMember(Parse, { trip, user: memberUser, role: 'member' });
  ownerRow = (await membershipOf(owner)).objectId;
  memberRow = (await membershipOf(member)).objectId;
});
afterAll(async () => t?.close());

describe('createTrip', () => {
  it('makes the creator the owner with an RSVP of yes', async () => {
    const row = await membershipOf(owner);
    expect(row).toMatchObject({ role: 'owner', rsvp: 'yes', displayName: 'Olivia' });
  });

  it('stores calendar dates as UTC midnight in the trip time zone', async () => {
    const trip = await t.api('GET', `/classes/Trip/${tripId}`, { session: owner.session });
    expect(trip.body.startDate.iso).toBe('2027-06-17T22:00:00.000Z');
    expect(trip.body.status).toBe('draft');
  });

  it('creates per-trip roles where organizers are a child of members', async () => {
    const roles = await t.api(
      'GET',
      `/roles?where=${encodeURIComponent(JSON.stringify({ name: { $regex: `^trip_${tripId}_` } }))}`,
      { master: true },
    );
    const names = roles.body.results.map((r: { name: string }) => r.name).sort();
    expect(names).toEqual([`trip_${tripId}_members`, `trip_${tripId}_organizers`]);
  });

  it('validates its input', async () => {
    const bad = await t.api('POST', '/functions/createTrip', {
      session: owner.session,
      body: { ...sampleTrip, endDate: '2027-01-01' },
    });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe(142);
    const home = await t.api('POST', '/functions/createTrip', {
      session: owner.session,
      body: { ...sampleTrip, theme: { id: 'home' } },
    });
    expect(home.status).toBe(400);
  });

  it('requires a signed-in user', async () => {
    expect((await t.api('POST', '/functions/createTrip', { body: sampleTrip })).status).toBe(400);
  });

  it('refuses anyone an administrator has not listed as an organizer', async () => {
    const guest = await t.signIn('guest', { organizer: false });
    const res = await t.api('POST', '/functions/createTrip', {
      session: guest.session,
      body: sampleTrip,
    });
    expectForbidden(res);
  });

  it('is the only way to create a trip', async () => {
    const res = await t.api('POST', '/classes/Trip', {
      session: owner.session,
      body: { ...sampleTrip, owner: { __type: 'Pointer', className: '_User', objectId: owner.id } },
    });
    expectForbidden(res);
  });
});

describe('Trip', () => {
  it('is readable by its members and organizers', async () => {
    for (const user of [owner, member]) {
      expect(
        (await t.api('GET', `/classes/Trip/${tripId}`, { session: user.session })).status,
      ).toBe(200);
    }
  });

  it('is invisible to people outside the trip and to anonymous requests', async () => {
    expect(
      (await t.api('GET', `/classes/Trip/${tripId}`, { session: outsider.session })).status,
    ).toBe(404);
    expect(
      (await t.api('GET', '/classes/Trip', { session: outsider.session })).body.results,
    ).toEqual([]);
    expectForbidden(await t.api('GET', '/classes/Trip'));
  });

  it('can be edited by organizers but not by members', async () => {
    const edit = { title: { default: 'Renamed' } };
    expect(
      (await t.api('PUT', `/classes/Trip/${tripId}`, { session: member.session, body: edit }))
        .status,
    ).toBe(404);
    expect(
      (await t.api('PUT', `/classes/Trip/${tripId}`, { session: owner.session, body: edit }))
        .status,
    ).toBe(200);
  });

  it('refuses organizer edits to ownership, roles, status and the ACL', async () => {
    const attempts = [
      { owner: { __type: 'Pointer', className: '_User', objectId: member.id } },
      { status: 'live' },
      { ACL: { '*': { read: true } } },
      { membersRole: { __type: 'Pointer', className: '_Role', objectId: 'x' } },
    ];
    for (const body of attempts) {
      const res = await t.api('PUT', `/classes/Trip/${tripId}`, { session: owner.session, body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.code).toBe(119);
    }
  });

  it('validates organizer edits', async () => {
    const res = await t.api('PUT', `/classes/Trip/${tripId}`, {
      session: owner.session,
      body: { theme: { id: 'nope' } },
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(142);
  });

  it('cannot be deleted through the REST API', async () => {
    expectForbidden(await t.api('DELETE', `/classes/Trip/${tripId}`, { session: owner.session }));
  });
});

describe('TripMember', () => {
  it('lets members see the roster of their own trip only', async () => {
    const roster = await t.api('GET', '/classes/TripMember', { session: member.session });
    expect(roster.body.results).toHaveLength(2);
    expect(
      (await t.api('GET', '/classes/TripMember', { session: outsider.session })).body.results,
    ).toEqual([]);
  });

  it('lets a member update their own RSVP', async () => {
    const res = await t.api('PUT', `/classes/TripMember/${memberRow}`, {
      session: member.session,
      body: { rsvp: 'maybe' },
    });
    expect(res.status).toBe(200);
  });

  it('refuses a member promoting themselves', async () => {
    const res = await t.api('PUT', `/classes/TripMember/${memberRow}`, {
      session: member.session,
      body: { role: 'owner' },
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(119);
  });

  it("refuses a member editing someone else's row", async () => {
    const res = await t.api('PUT', `/classes/TripMember/${ownerRow}`, {
      session: member.session,
      body: { rsvp: 'no' },
    });
    expect(res.status).toBe(404);
  });

  it('refuses joining a trip by creating a row directly', async () => {
    const res = await t.api('POST', '/classes/TripMember', {
      session: outsider.session,
      body: {
        trip: { __type: 'Pointer', className: 'Trip', objectId: tripId },
        user: { __type: 'Pointer', className: '_User', objectId: outsider.id },
        role: 'member',
      },
    });
    expectForbidden(res);
  });

  it('takes fun facts only through saveMyCard (security-review-2.md, S30)', async () => {
    const res = await t.api('PUT', `/classes/TripMember/${memberRow}`, {
      session: member.session,
      body: { funFacts: Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`k${i}`, 'x'])) },
    });
    expectForbidden(res);
  });

  it("refuses an organizer editing a member's row over REST", async () => {
    const res = await t.api('PUT', `/classes/TripMember/${memberRow}`, {
      session: owner.session,
      body: { rsvp: 'no' },
    });
    expectForbidden(res);
  });

  it('validates RSVP values', async () => {
    const res = await t.api('PUT', `/classes/TripMember/${memberRow}`, {
      session: member.session,
      body: { rsvp: 'definitely' },
    });
    expect(res.status).toBe(400);
  });

  it('keeps one membership per user and trip', async () => {
    const Parse = t.server.parse;
    const trip = Parse.Object.extend('Trip').createWithoutData(tripId);
    const user = Parse.User.createWithoutData(member.id) as InstanceType<typeof Parse.User>;
    const again = await addTripMember(Parse, { trip, user, role: 'member' });
    expect(again.id).toBe(memberRow);
  });
});

describe('TripMemberPrivate (sensitive data)', () => {
  const privateRowOf = async (row: string, session?: string) =>
    t.api(
      'GET',
      `/classes/TripMemberPrivate?where=${encodeURIComponent(JSON.stringify({ tripMember: { __type: 'Pointer', className: 'TripMember', objectId: row } }))}`,
      session ? { session } : { master: true },
    );

  // Organizers see needs only through functions that audit the read
  // (docs/plans/security-review.md, S9): not even they query it.
  it('is not readable over REST by anyone: the member, organizers or outsiders', async () => {
    for (const session of [member.session, owner.session, outsider.session])
      expectForbidden(await privateRowOf(memberRow, session));
  });

  it('gives the member their own consent through myTripConsent, and nobody else’s', async () => {
    const mine = await t.ok('myTripConsent', { tripId }, member.session);
    expect(mine).toHaveProperty('consent');
    expect((await t.call('myTripConsent', { tripId }, outsider.session)).code).toBe(101);
  });

  it('cannot be written by anyone through the REST API, not even its owner or organizers', async () => {
    const row = (await privateRowOf(memberRow)).body.results[0].objectId;
    for (const session of [member.session, owner.session]) {
      const res = await t.api('PUT', `/classes/TripMemberPrivate/${row}`, {
        session,
        body: { profileSnapshot: { allergies: [] } },
      });
      expectForbidden(res);
    }
  });
});

describe('roles and schema lockdown', () => {
  it('refuses clients reading, creating or joining roles', async () => {
    expectForbidden(await t.api('GET', '/roles', { session: outsider.session }));
    const res = await t.api('POST', '/roles', {
      session: outsider.session,
      body: {
        name: `trip_${tripId}_organizers_2`,
        ACL: {},
        users: {
          __op: 'AddRelation',
          objects: [{ __type: 'Pointer', className: '_User', objectId: outsider.id }],
        },
      },
    });
    expectForbidden(res);
    expectForbidden(await t.api('GET', '/classes/_Role', { session: outsider.session }));
  });

  it('refuses client class creation and schema access', async () => {
    expectForbidden(
      await t.api('POST', '/classes/Anything', { session: outsider.session, body: { a: 1 } }),
    );
    expectForbidden(await t.api('GET', '/schemas', { session: outsider.session }));
  });

  it('refuses adding fields to a defined class', async () => {
    const res = await t.api('PUT', `/classes/Trip/${tripId}`, {
      session: owner.session,
      body: { secretField: 'x' },
    });
    expect(res.status).toBe(400);
  });

  it('refuses the batch, aggregate, config and installation routes', async () => {
    for (const [method, path] of [
      ['POST', '/batch'],
      ['GET', '/aggregate/Trip'],
      ['GET', '/config'],
      ['POST', '/installations'],
    ] as const) {
      const res = await t.api(method, path, {
        session: owner.session,
        body: method === 'POST' ? {} : undefined,
      });
      expectForbidden(res, path);
    }
  });
});
