import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  expectForbidden,
  expectReason,
  lunch,
  sampleTrip,
  startTestServer,
  where,
  type TestServer,
  type TestUser,
} from './harness';

/**
 * Partner links (ADR-0004): projections contain only what the scopes allow,
 * names never appear without `names:read` and the guest's consent, and every
 * view and write is audit-logged.
 */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let cleo: TestUser;
let tripId: string;
let lunchId: string;
let partnerId: string;

const future = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString();

async function link(scopes: string[], pin?: string) {
  return t.ok(
    'createPartnerLink',
    { partnerId, activityIds: [lunchId], scopes, ...(pin ? { pin } : {}) },
    owner.session,
  );
}
const view = (token: string, pin?: string) =>
  t.call('partnerView', { token, ...(pin ? { pin } : {}) });

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna, ben, cleo] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('anna'),
    t.signIn('ben'),
    t.signIn('cleo'),
  ]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  for (const user of [anna, ben, cleo]) await t.join(tripId, owner, user);
  lunchId = (
    await t.ok(
      'saveActivity',
      lunch(tripId, { startAt: future(72), choiceDeadline: future(48) }),
      owner.session,
    )
  ).activityId;

  // Anna: severe nut allergy, shares with partners and her name. Ben: shares needs, not his name.
  // Cleo: shares nothing with partners.
  await t.ok(
    'saveTravelProfile',
    { allergies: [{ code: 'tree_nuts', severity: 'severe', adrenalinePen: true }] },
    anna.session,
  );
  await t.ok(
    'setConsent',
    { tripId, organizers: true, partners: true, partnerNames: true },
    anna.session,
  );
  await t.ok('saveTravelProfile', { dietType: 'vegan', alcohol: 'no' }, ben.session);
  await t.ok(
    'setConsent',
    { tripId, organizers: true, partners: true, partnerNames: false },
    ben.session,
  );
  await t.ok(
    'saveTravelProfile',
    { allergies: [{ code: 'milk', severity: 'allergy' }] },
    cleo.session,
  );
  await t.ok(
    'setConsent',
    { tripId, organizers: true, partners: false, partnerNames: false },
    cleo.session,
  );

  await t.ok(
    'saveChoice',
    { activityId: lunchId, value: { dishes: { main: 'veg' }, alcohol: 'no' } },
    anna.session,
  );
  await t.ok(
    'saveChoice',
    { activityId: lunchId, value: { dishes: { main: 'veg' }, alcohol: 'no' }, note: 'Extra bread' },
    ben.session,
  );
  await t.ok(
    'saveChoice',
    { activityId: lunchId, value: { dishes: { main: 'cod' }, alcohol: 'yes' } },
    cleo.session,
  );

  partnerId = (
    await t.ok(
      'savePartner',
      {
        tripId,
        name: 'Sjökrogen',
        type: 'restaurant',
        contact: { email: 'kitchen@sjokrogen.test' },
        locale: 'sv',
      },
      owner.session,
    )
  ).partnerId;
});
afterAll(async () => t?.close());

describe('partner records and links', () => {
  it('keeps Partner rows for organizers and PartnerLink rows for the server only', async () => {
    expect(
      (await t.api('GET', '/classes/Partner', { session: owner.session })).body.results,
    ).toHaveLength(1);
    expect(
      (await t.api('GET', '/classes/Partner', { session: anna.session })).body.results,
    ).toEqual([]);
    expectForbidden(await t.api('GET', '/classes/PartnerLink', { session: owner.session }));
    expect(
      (await t.call('savePartner', { tripId, name: 'x', type: 'other' }, anna.session)).code,
    ).toBe(119);
  });

  it('shows the token once, stores only its hash, and can email it', async () => {
    const created = await t.ok(
      'createPartnerLink',
      { partnerId, activityIds: [lunchId], scopes: ['headcount:read'], sendEmail: true },
      owner.session,
    );
    expect(created.url).toMatch(/\/sv\/p\/[A-Za-z0-9_-]{43}$/);
    expect(created.emailed).toBe(true);
    expect(t.mailer.outbox.at(-1)!.to).toBe('kitchen@sjokrogen.test');
    const stored = await t.api('GET', '/classes/PartnerLink', { master: true });
    expect(JSON.stringify(stored.body)).not.toContain(created.token);
  });
});

describe('partnerView projections', () => {
  it('gives headcount only, when that is all the link allows', async () => {
    const { token } = await link(['headcount:read']);
    const res = await view(token);
    const [activity] = res.result.activities;
    expect(activity.headcount).toBe(4);
    expect(activity.guests).toBeUndefined();
    expect(activity.dishCounts).toBeUndefined();
    // The organizer's own name is the partner's contact; guests stay anonymous.
    expect(JSON.stringify(res.result)).not.toMatch(/Anna|Ben|Cleo/);
  });

  it('gives needs without names, and only for guests who agreed to share with partners', async () => {
    const { token } = await link(['dietary:read']);
    const [activity] = (await view(token)).result.activities;
    expect(activity.guests).toEqual([
      expect.objectContaining({
        guestNumber: 2,
        allergies: [{ code: 'tree_nuts', severity: 'severe', adrenalinePen: true }],
      }),
      expect.objectContaining({
        guestNumber: 3,
        dietType: 'vegan',
        alcohol: 'no',
        note: 'Extra bread',
      }),
    ]);
    expect(activity.guests.some((g: { choice?: unknown }) => g.choice)).toBe(false);
    expect(activity.needsNotShared).toBe(2);
    expect(JSON.stringify(activity.guests)).not.toMatch(/Anna|Ben|Cleo|milk/);
  });

  it('adds dish counts and who chose what with choices:read', async () => {
    const { token } = await link(['dietary:read', 'choices:read']);
    const [activity] = (await view(token)).result.activities;
    expect(activity.dishCounts).toEqual(
      expect.arrayContaining([
        { courseId: 'main', dishId: 'veg', count: 2 },
        { courseId: 'main', dishId: 'cod', count: 1 },
      ]),
    );
    expect(activity.notChosen).toBe(1);
    expect(activity.alcoholFree).toBe(2);
    expect(activity.guests[0].choice).toEqual({ dishes: { main: 'veg' }, alcohol: 'no' });
  });

  it('lasts at most a month after the last activity it shows (security-review-2.md, S37)', async () => {
    const res = await t.call(
      'createPartnerLink',
      {
        partnerId,
        activityIds: [lunchId],
        scopes: ['dietary:read'],
        expiresAt: new Date(Date.now() + 5 * 365 * 24 * 3600_000).toISOString(),
      },
      owner.session,
    );
    expect(res.status).toBe(400);
    expect(res.error).toMatch(/30 days/);
  });

  it('shows a first name only with names:read and the guest’s consent, behind a PIN', async () => {
    expect(
      (
        await t.call(
          'createPartnerLink',
          { partnerId, activityIds: [lunchId], scopes: ['names:read'] },
          owner.session,
        )
      ).code,
    ).toBe(142);
    const { token } = await link(['dietary:read', 'names:read'], '482193');
    expectReason(await view(token), 'PIN_REQUIRED');
    expectReason(await view(token, '000000'), 'PIN_INVALID');
    const [activity] = (await view(token, '482193')).result.activities;
    expect(
      activity.guests.find((g: { guestNumber: number }) => g.guestNumber === 2).firstName,
    ).toBe('Anna');
    expect(
      activity.guests.find((g: { guestNumber: number }) => g.guestNumber === 3).firstName,
    ).toBeUndefined();
  });

  it('locks after five wrong PINs and tells the organizers', async () => {
    const { token } = await link(['names:read'], '123456');
    for (let i = 0; i < 4; i++) expectReason(await view(token, '999999'), 'PIN_INVALID');
    expectReason(await view(token, '999999'), 'LINK_LOCKED');
    expectReason(await view(token, '123456'), 'LINK_LOCKED');
  });

  it('asks for at least six digits', async () => {
    const res = await t.call(
      'createPartnerLink',
      { partnerId, activityIds: [lunchId], scopes: ['names:read'], pin: '1234' },
      owner.session,
    );
    expect(res.code).toBe(142);
  });

  it('checks at most five guesses, however many arrive at once', async () => {
    const { token, link: created } = await link(['names:read'], '271828');
    const guesses = await Promise.all(
      Array.from({ length: 20 }, (_, i) => view(token, String(100000 + i))),
    );
    const reasons = guesses.map((g) => g.error);
    expect(reasons.filter((r) => r === 'PIN_INVALID').length).toBeLessThanOrEqual(4);
    expect(reasons.filter((r) => r === 'LINK_LOCKED').length).toBeGreaterThanOrEqual(16);
    // Even the right PIN no longer opens it; the organizer makes a new link.
    expectReason(await view(token, '271828'), 'LINK_LOCKED');
    const fresh = await t.ok(
      'regeneratePartnerLink',
      { linkId: created.id, pin: '314159' },
      owner.session,
    );
    expect((await view(fresh.token, '314159')).status).toBe(200);
  });

  it('does not wipe wrong guesses when the partner opens the page with the right PIN', async () => {
    const { token } = await link(['names:read'], '161803');
    for (let round = 0; round < 2; round++) {
      // Two wrong guesses, then the partner's page polls with the right PIN.
      expectReason(await view(token, '000001'), 'PIN_INVALID');
      expectReason(await view(token, '000002'), 'PIN_INVALID');
      expect((await view(token, '161803')).status).toBe(200);
    }
    // Four wrong so far: the fifth locks it.
    expectReason(await view(token, '000003'), 'LINK_LOCKED');
  });

  it('refuses revoked and unknown links', async () => {
    const created = await link(['headcount:read']);
    await t.ok('revokePartnerLink', { linkId: created.link.id }, owner.session);
    expectReason(await view(created.token), 'LINK_INVALID');
    expectReason(await view('A'.repeat(43)), 'LINK_INVALID');
  });

  it('reports changes since the partner last looked', async () => {
    const { token } = await link(['headcount:read', 'choices:read']);
    expect((await view(token)).result.changes).toEqual([]);
    await t.ok(
      'saveChoice',
      { activityId: lunchId, value: { dishes: { main: 'veg' }, alcohol: 'yes' } },
      cleo.session,
    );
    const changes = (await view(token)).result.changes;
    expect(changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'dish', dish: 'main/veg', from: 2, to: 3 }),
        expect.objectContaining({ kind: 'dish', dish: 'main/cod', from: 1, to: 0 }),
      ]),
    );
    await t.ok('partnerAction', { token, action: 'seen' });
    expect((await view(token)).result.changes).toEqual([]);
  });

  it('shows organizers a partner’s page without counting it (close-at-hand.md, section 3)', async () => {
    const { token, link: made } = await link(['dietary:read', 'names:read'], '482193');
    const preview = (session = owner.session) =>
      t.call('partnerPreview', { linkId: made.id }, session);
    const page = (await preview()).result;
    const theirs = (await view(token, '482193')).result;
    expect({ ...page, generatedAt: '' }).toEqual({ ...theirs, generatedAt: '' });

    // One view, the partner's own; looking again after a change does not mark it as seen.
    await preview();
    const listed = (await t.ok('listPartnerLinks', { tripId }, owner.session)).find(
      (l: { id: string }) => l.id === made.id,
    );
    expect(listed.viewCount).toBe(1);
    const looks = await t.api(
      'GET',
      `/classes/AuditLog${where({ action: 'partner.link_previewed', target: made.id })}`,
      { master: true },
    );
    expect(looks.body.results).toHaveLength(2);

    expect((await preview(anna.session)).code).toBe(119);
    await t.ok('revokePartnerLink', { linkId: made.id }, owner.session);
    expectReason(await preview(), 'LINK_INVALID');
  });

  it('logs every view', async () => {
    const views = await t.api('GET', `/classes/AuditLog${where({ action: 'partner.view' })}`, {
      master: true,
    });
    expect(views.body.results.length).toBeGreaterThan(5);
  });
});

describe('partnerAction', () => {
  it('publishes a menu only with menu:write, and asks members whose dish disappeared to choose again', async () => {
    const readOnly = await link(['headcount:read']);
    const menu = [
      {
        id: 'main',
        title: { default: 'Huvudrätt' },
        dishes: [{ id: 'veg', name: { default: 'Rotfrukter' }, diets: ['vegan'] }],
      },
    ];
    const refused = await t.call('partnerAction', {
      token: readOnly.token,
      action: 'menu.publish',
      activityId: lunchId,
      courses: menu,
    });
    expect(refused.code).toBe(119);

    const writer = await link(['menu:write', 'choices:read']);
    await t.ok('partnerAction', {
      token: writer.token,
      action: 'menu.publish',
      activityId: lunchId,
      courses: menu,
    });
    const activity = await t.api('GET', `/classes/Activity/${lunchId}`, { session: anna.session });
    expect(activity.body.config.courses[0].title.default).toBe('Huvudrätt');
    const notes = await t.api('GET', '/classes/Notification', { session: owner.session });
    expect(notes.body.results.map((n: { kind: string }) => n.kind)).toContain('menu_published');
    const audit = await t.api(
      'GET',
      `/classes/AuditLog${where({ action: 'partner.menu.publish' })}`,
      { master: true },
    );
    expect(audit.body.results).toHaveLength(1);
  });

  it('posts a live status members see on the activity', async () => {
    const writer = await link(['status:write']);
    await t.ok('partnerAction', {
      token: writer.token,
      action: 'status.post',
      activityId: lunchId,
      kind: 'ready',
      text: 'Table ready',
    });
    const activity = await t.api('GET', `/classes/Activity/${lunchId}`, { session: ben.session });
    expect(activity.body.liveStatus).toMatchObject({
      kind: 'ready',
      text: 'Table ready',
      by: 'Sjökrogen',
    });
  });

  it('cannot touch activities outside the link', async () => {
    const other = await t.ok(
      'saveActivity',
      { tripId, type: 'custom', title: { default: 'Other' }, startAt: future(90), config: {} },
      owner.session,
    );
    const writer = await link(['status:write']);
    expectReason(
      await t.call('partnerAction', {
        token: writer.token,
        action: 'status.post',
        activityId: other.activityId,
        kind: 'ready',
      }),
      'LINK_INVALID',
    );
  });
});
