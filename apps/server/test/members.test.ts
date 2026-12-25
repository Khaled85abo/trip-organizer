import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  expectForbidden,
  sampleTrip,
  startTestServer,
  where,
  type TestServer,
  type TestUser,
} from './harness';

/**
 * Who is on a trip (docs/02-roles-and-permissions.md, docs/plans/security-review.md
 * S7): organizers remove members and change roles, the owner hands the trip
 * over, anyone else can leave. Removal deletes everything that is the member's
 * and takes them out of every ACL of the trip.
 */
let t: TestServer;
let owner: TestUser;
let carl: TestUser;
let anna: TestUser;
let ben: TestUser;
let mika: TestUser;
let tripId: string;
let carlRow: string;
let annaRow: string;
let benRow: string;
let mikaRow: string;

const here = { lat: 59.3247, lng: 18.0749, accuracy: 12 };
const read = (className: string, id: string, user: TestUser) =>
  t.api('GET', `/classes/${className}/${id}`, { session: user.session });
const masterRead = (className: string, id: string) =>
  t.api('GET', `/classes/${className}/${id}`, { master: true });

beforeAll(async () => {
  t = await startTestServer();
  [owner, carl, anna, ben, mika] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('carl'),
    t.signIn('anna'),
    t.signIn('ben'),
    t.signIn('mika'),
  ]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  carlRow = await t.join(tripId, owner, carl, 'co_organizer');
  annaRow = await t.join(tripId, owner, anna);
  benRow = await t.join(tripId, owner, ben);
  mikaRow = await t.join(tripId, owner, mika, 'helper');
});
afterAll(async () => t?.close());

describe('removing a member', () => {
  it('is for organizers only', async () => {
    expect((await t.call('removeMember', { tripId, memberId: annaRow }, ben.session)).code).toBe(
      119,
    );
    expect((await t.call('removeMember', { tripId, memberId: owner.id }, carl.session)).code).toBe(
      101,
    );
  });

  it('never removes the owner, nor the organizer doing it', async () => {
    const ownerRow = (
      await t.api('GET', `/classes/TripMember${where({ role: 'owner' })}`, {
        session: owner.session,
      })
    ).body.results[0].objectId as string;
    expect((await t.call('removeMember', { tripId, memberId: ownerRow }, carl.session)).code).toBe(
      119,
    );
    expect((await t.call('removeMember', { tripId, memberId: carlRow }, carl.session)).code).toBe(
      142,
    );
  });

  it('deletes everything that is theirs and closes every door', async () => {
    // Anna's needs, a photo, her shared location; Ben shares his with her.
    await t.ok(
      'saveTravelProfile',
      { dietType: 'vegan', allergies: [], intolerances: [], alcohol: 'no', accessibility: {} },
      anna.session,
    );
    await t.ok(
      'setConsent',
      { tripId, organizers: true, partners: false, partnerNames: false },
      anna.session,
    );
    const { photoId } = await t.ok(
      'addPhoto',
      { tripId, uploadId: await t.uploaded(anna.session, tripId, 'photo') },
      anna.session,
    );
    const photoKeys = (await masterRead('Photo', photoId)).body.file as Record<string, string>;
    const { shareId: annaShare } = await t.ok(
      'shareLocation',
      { tripId, audience: { everyone: true }, minutes: 60, location: here },
      anna.session,
    );
    const { shareId: benShare } = await t.ok(
      'shareLocation',
      { tripId, audience: { members: [annaRow] }, minutes: 60, location: here },
      ben.session,
    );
    expect((await read('LocationShare', benShare, anna)).status).toBe(200);
    const privateRow = (
      await t.api(
        'GET',
        `/classes/TripMemberPrivate${where({ tripMember: { __type: 'Pointer', className: 'TripMember', objectId: annaRow } })}`,
        { master: true },
      )
    ).body.results[0].objectId as string;

    await t.ok('removeMember', { tripId, memberId: annaRow }, owner.session);

    // Gone: her membership, private row, photo (and its files), shared location.
    for (const [className, id] of [
      ['TripMember', annaRow],
      ['TripMemberPrivate', privateRow],
      ['Photo', photoId],
      ['LocationShare', annaShare],
    ] as const)
      expect((await masterRead(className, id)).status, className).toBe(404);
    for (const key of [photoKeys.key, photoKeys.thumbKey, photoKeys.originalKey].filter(Boolean))
      expect(await t.server.files.stat(key!)).toBeNull();
    // She reads nothing of the trip any more, Ben's location included.
    expectForbidden(await read('Trip', tripId, anna), 'trip');
    expectForbidden(await read('LocationShare', benShare, anna), 'share');
    const share = (await masterRead('LocationShare', benShare)).body;
    expect(share.audience.members).toEqual([]);
    // Her invitation cannot bring her back; an organizer can invite her again.
    const invitations = await t.api('GET', `/classes/Invitation${where({ email: anna.email })}`, {
      master: true,
    });
    expect(invitations.body.results).toHaveLength(0);
    // Her reusable profile is hers, not the trip's: it stays.
    expect(
      (await t.api('GET', '/classes/TravelProfile', { session: anna.session })).body.results,
    ).toHaveLength(1);
  });
});

describe('leaving', () => {
  it('is open to everyone but the owner', async () => {
    expect((await t.call('leaveTrip', { tripId }, owner.session)).code).toBe(142);
    await t.ok('leaveTrip', { tripId }, ben.session);
    expectForbidden(await read('Trip', tripId, ben));
    expect((await masterRead('TripMember', benRow)).status).toBe(404);
  });
});

describe('roles', () => {
  it('an organizer makes a helper a member, and the help they could see as a guide closes', async () => {
    const asker = await t.signIn('sara');
    await t.join(tripId, owner, asker);
    const { requestId } = await t.ok(
      'askForHelp',
      { tripId, kind: 'lost', message: 'Near a red kiosk', location: here, shareMinutes: 30 },
      asker.session,
    );
    expect((await read('HelpRequest', requestId, mika)).status).toBe(200);
    expect(
      (await t.call('setMemberRole', { tripId, memberId: mikaRow, role: 'member' }, mika.session))
        .code,
    ).toBe(119);
    await t.ok('setMemberRole', { tripId, memberId: mikaRow, role: 'member' }, carl.session);
    expectForbidden(await read('HelpRequest', requestId, mika));
    expect((await read('TripMember', mikaRow, mika)).body.role).toBe('member');
  });

  it('promoting to co-organizer opens the organizer tools, demoting closes them', async () => {
    expect((await t.call('listInvitations', { tripId }, mika.session)).code).toBe(119);
    await t.ok('setMemberRole', { tripId, memberId: mikaRow, role: 'co_organizer' }, owner.session);
    expect((await t.call('listInvitations', { tripId }, mika.session)).status).toBe(200);
    await t.ok('setMemberRole', { tripId, memberId: mikaRow, role: 'member' }, owner.session);
    expect((await t.call('listInvitations', { tripId }, mika.session)).code).toBe(119);
  });
});

describe('handing the trip over', () => {
  it('is for the owner only, who stays on as a co-organizer', async () => {
    expect(
      (await t.call('transferOwnership', { tripId, memberId: carlRow }, carl.session)).code,
    ).toBe(119);
    await t.ok('transferOwnership', { tripId, memberId: carlRow }, owner.session);
    expect((await read('TripMember', carlRow, carl)).body.role).toBe('owner');
    expect((await masterRead('Trip', tripId)).body.owner.objectId).toBe(carl.id);
    const olivia = (
      await t.api(
        'GET',
        `/classes/TripMember${where({ user: { __type: 'Pointer', className: '_User', objectId: owner.id } })}`,
        { session: owner.session },
      )
    ).body.results[0];
    expect(olivia.role).toBe('co_organizer');
    // The new owner cannot be removed; the old one can now leave.
    expect((await t.call('removeMember', { tripId, memberId: carlRow }, owner.session)).code).toBe(
      119,
    );
    await t.ok('leaveTrip', { tripId }, owner.session);
  });
});
