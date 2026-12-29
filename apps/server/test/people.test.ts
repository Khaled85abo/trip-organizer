import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { themes } from '@trip-organizer/shared';
import {
  expectForbidden,
  expectReason,
  sampleTrip,
  startTestServer,
  where,
  ptr,
  type TestServer,
  type TestUser,
} from './harness';

/**
 * Invitations, the travel profile and consent (docs/06-architecture.md#invitation-flow,
 * docs/08-privacy-and-security.md#consent).
 */
let t: TestServer;
let owner: TestUser;
let member: TestUser;
let stranger: TestUser;
let tripId: string;
let memberRow: string;

const profile = {
  dietType: 'vegetarian',
  allergies: [{ code: 'tree_nuts', severity: 'severe', adrenalinePen: true }],
  intolerances: [],
  alcohol: 'no',
  accessibility: { motionSickness: true },
  emergencyContact: { name: 'Sam', phone: '+46 70 111 11 11', relation: 'partner' },
  phone: '+46 70 000 00 00',
};

/** What is stored (master): no client reads the private row over REST. */
const privateRow = (_who?: string) =>
  t.api('GET', `/classes/TripMemberPrivate${where({ tripMember: ptr('TripMember', memberRow) })}`, {
    master: true,
  });

beforeAll(async () => {
  t = await startTestServer();
  [owner, member, stranger] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('mika'),
    t.signIn('stranger'),
  ]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
});
afterAll(async () => t?.close());

describe('invitations', () => {
  it('sends a themed email with a personal link and moves the trip to planning', async () => {
    const result = await t.ok(
      'inviteMembers',
      { tripId, emails: ['MIKA@example.test', 'mika@example.test'], locale: 'sv' },
      owner.session,
    );
    expect(result.sent).toEqual(['mika@example.test']);
    const mail = t.mailer.outbox.at(-1)!;
    expect(mail.to).toBe('mika@example.test');
    expect(mail.subject).toBe('Olivia har bjudit in dig till Archipelago kick-off');
    expect(mail.text).toMatch(/http:\/\/localhost:3000\/sv\/invite\/[A-Za-z0-9_-]{43}/);
    // In the trip's theme: its hero gradient and its call-to-action colours.
    expect(mail.html).toContain(themes.archipelago.light.gradients.hero);
    expect(mail.html).toContain(themes.archipelago.light.colors['on-cta']);
    const trip = await t.api('GET', `/classes/Trip/${tripId}`, { session: owner.session });
    expect(trip.body.status).toBe('planning');
  });

  it('can only be sent by organizers', async () => {
    const res = await t.call(
      'inviteMembers',
      { tripId, emails: ['x@example.test'] },
      stranger.session,
    );
    expect(res.code).toBe(101);
  });

  it('stores only a hash of the token, and is never readable through the REST API', async () => {
    expectForbidden(await t.api('GET', '/classes/Invitation', { session: owner.session }));
    const stored = await t.api('GET', '/classes/Invitation', { master: true });
    const token = t.inviteTokenFor(member.email);
    expect(JSON.stringify(stored.body)).not.toContain(token);
  });

  it('previews the trip without sign-in and without member data', async () => {
    const preview = await t.ok('getInvitationPreview', { token: t.inviteTokenFor(member.email) });
    expect(preview).toMatchObject({
      status: 'sent',
      emailHint: 'm•••@example.test',
      organizerName: 'Olivia',
      trip: { title: { default: 'Archipelago kick-off' }, theme: { id: 'archipelago' } },
    });
    expect(Object.keys(preview.trip)).not.toContain('owner');
    // A forwarded link shows the address only masked (docs/plans/security-review.md, S17).
    expect(JSON.stringify(preview)).not.toContain(member.email);
    expect((await t.ok('getInvitationPreview', { token: 'x'.repeat(43) })).status).toBe('invalid');
  });

  it('adds the invited person as a member when their email matches', async () => {
    const res = await t.ok(
      'acceptInvitation',
      { token: t.inviteTokenFor(member.email) },
      member.session,
    );
    expect(res).toEqual({ status: 'accepted', tripId });
    const rows = await t.api('GET', '/classes/TripMember', { session: member.session });
    const mine = rows.body.results.find(
      (r: { user?: { objectId: string } }) => r.user?.objectId === member.id,
    );
    expect(mine).toMatchObject({ role: 'member', rsvp: 'yes', guestNumber: 2 });
    memberRow = mine.objectId;
  });

  it('cannot be used twice by someone else', async () => {
    expectReason(
      await t.call('acceptInvitation', { token: t.inviteTokenFor(member.email) }, stranger.session),
      'INVITATION_USED',
    );
  });

  it('waits for approval when the signed-in email differs, then lets an organizer approve', async () => {
    await t.ok('inviteMembers', { tripId, emails: ['old-address@example.test'] }, owner.session);
    const res = await t.ok(
      'acceptInvitation',
      { token: t.inviteTokenFor('old-address@example.test') },
      stranger.session,
    );
    expect(res.status).toBe('needs_approval');
    expect(
      (await t.api('GET', '/classes/Trip', { session: stranger.session })).body.results,
    ).toEqual([]);
    // The organizer hears in the app now, and by email in the hourly digest (D11).
    const digest = (
      await t.api('GET', `/classes/EmailDigest${where({ kind: 'organizer', to: owner.email })}`, {
        master: true,
      })
    ).body.results[0] as { items: { text: string }[] };
    expect(digest.items.map((i) => i.text)).toContain(
      'Stranger wants to join Archipelago kick-off. Approve or decline.',
    );

    const list = await t.ok('listInvitations', { tripId }, owner.session);
    const pending = list.find((i: { status: string }) => i.status === 'needs_approval');
    expect(pending.acceptedByName).toBe('Stranger');
    expect(
      (
        await t.call(
          'approveInvitation',
          { invitationId: pending.id, approve: true },
          member.session,
        )
      ).code,
    ).toBe(119);
    await t.ok('approveInvitation', { invitationId: pending.id, approve: true }, owner.session);
    expect(
      (await t.api('GET', '/classes/Trip', { session: stranger.session })).body.results,
    ).toHaveLength(1);
  });

  it('refuses revoked and expired invitations', async () => {
    await t.ok('inviteMembers', { tripId, emails: ['late@example.test'] }, owner.session);
    const token = t.inviteTokenFor('late@example.test');
    const list = await t.ok('listInvitations', { tripId }, owner.session);
    const id = list.find((i: { email: string }) => i.email === 'late@example.test').id;
    await t.ok('revokeInvitation', { invitationId: id }, owner.session);
    expectReason(
      await t.call('acceptInvitation', { token }, stranger.session),
      'INVITATION_INVALID',
    );
  });
});

describe('travel profile and consent', () => {
  it('is the owner’s alone: organizers never read it directly', async () => {
    await t.ok('saveTravelProfile', profile, member.session);
    expect(
      (await t.api('GET', '/classes/TravelProfile', { session: member.session })).body.results,
    ).toHaveLength(1);
    expect(
      (await t.api('GET', '/classes/TravelProfile', { session: owner.session })).body.results,
    ).toEqual([]);
    expectForbidden(
      await t.api('POST', '/classes/TravelProfile', {
        session: member.session,
        body: { dietType: 'vegan' },
      }),
    );
  });

  it('validates the profile', async () => {
    const res = await t.call(
      'saveTravelProfile',
      { ...profile, allergies: [{ code: 'gluten', severity: 'severe' }] },
      member.session,
    );
    expect(res.code).toBe(142);
  });

  it('reaches the trip only after consent, without phone or the emergency contact unless agreed', async () => {
    expect((await privateRow(owner.session)).body.results[0].profileSnapshot).toBeUndefined();
    await t.ok(
      'setConsent',
      {
        tripId,
        organizers: true,
        partners: true,
        partnerNames: false,
        shareEmergencyContact: false,
      },
      member.session,
    );
    const row = (await privateRow(owner.session)).body.results[0];
    expect(row.profileSnapshot).toMatchObject({ dietType: 'vegetarian', alcohol: 'no' });
    expect(row.profileSnapshot.phone).toBeUndefined();
    expect(row.emergencyContact).toBeUndefined();
    expect(row.consent).toMatchObject({
      organizers: true,
      partners: true,
      partnerNames: false,
      version: 1,
    });
  });

  it('follows profile changes while consent is active', async () => {
    await t.ok('saveTravelProfile', { ...profile, dietType: 'vegan' }, member.session);
    expect((await privateRow(owner.session)).body.results[0].profileSnapshot.dietType).toBe(
      'vegan',
    );
  });

  it('is cleared at once when consent is withdrawn, and organizers are told', async () => {
    await t.ok(
      'setConsent',
      { tripId, organizers: false, partners: true, partnerNames: true },
      member.session,
    );
    const row = (await privateRow(owner.session)).body.results[0];
    expect(row.profileSnapshot).toBeUndefined();
    expect(row.consent).toMatchObject({ organizers: false, partners: false, partnerNames: false });
    expect(row.consent.withdrawnAt).toBeDefined();
    const notes = await t.api('GET', '/classes/Notification', { session: owner.session });
    expect(notes.body.results.map((n: { kind: string }) => n.kind)).toContain('consent_withdrawn');
  });

  it('is never readable over REST, by other members or anyone else', async () => {
    for (const who of [stranger, owner, member])
      expectForbidden(
        await t.api(
          'GET',
          `/classes/TripMemberPrivate${where({ tripMember: ptr('TripMember', memberRow) })}`,
          { session: who.session },
        ),
      );
  });
});

describe('notifications', () => {
  it('belong to their recipient only and can be marked read', async () => {
    const mine = await t.api('GET', '/classes/Notification', { session: owner.session });
    expect(mine.body.results.length).toBeGreaterThan(0);
    expect(
      (await t.api('GET', '/classes/Notification', { session: member.session })).body.results.every(
        (n: { user: { objectId: string } }) => n.user.objectId === member.id,
      ),
    ).toBe(true);
    await t.ok('markNotificationsRead', {}, owner.session);
    const after = await t.api('GET', '/classes/Notification', { session: owner.session });
    expect(after.body.results.every((n: { readAt?: unknown }) => n.readAt)).toBe(true);
    expectForbidden(
      await t.api('PUT', `/classes/Notification/${after.body.results[0].objectId}`, {
        session: owner.session,
        body: { kind: 'x' },
      }),
    );
  });
});
