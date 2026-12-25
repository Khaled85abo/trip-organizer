import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { purgeHealthData, type JobContext } from '../src/worker/jobs';
import {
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
 * The day's companions (docs/plans/day-companions.md): the meal check, read
 * only by the member and the organizers, counted for the kitchen.
 */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let outsider: TestUser;
let tripId: string;
let pastLunch: string;
let laterLunch: string;

const at = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString();

const holidayCalls: string[] = [];

beforeAll(async () => {
  t = await startTestServer({
    env: { HOLIDAYS_URL: 'https://holidays.test/api/v3' },
    fetch: async (input) => {
      const url = String(input);
      holidayCalls.push(url);
      return Response.json([
        { date: '2027-06-19', localName: 'Testdagen', name: 'Test Day', global: true },
        { date: '2027-06-20', localName: 'Bara i Skåne', name: 'Regional', global: false },
        { date: '2027-12-25', localName: 'Juldagen', name: 'Christmas Day', global: true },
      ]);
    },
  });
  [owner, anna, ben, outsider] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('anna'),
    t.signIn('ben'),
    t.signIn('oscar'),
  ]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  for (const user of [anna, ben]) await t.join(tripId, owner, user);
  pastLunch = (
    await t.ok(
      'saveActivity',
      lunch(tripId, { startAt: at(-3), endAt: at(-2), choiceDeadline: at(-4) }),
      owner.session,
    )
  ).activityId;
  laterLunch = (
    await t.ok(
      'saveActivity',
      lunch(tripId, { startAt: at(5), choiceDeadline: at(4) }),
      owner.session,
    )
  ).activityId;
});
afterAll(async () => {
  await t?.close();
});

describe('meal check', () => {
  it('takes one answer per member, and tells the organizers about a problem', async () => {
    await t.ok('checkMeal', { tripId, activityId: pastLunch, ok: true }, ben.session);
    await t.ok(
      'checkMeal',
      { tripId, activityId: pastLunch, ok: false, note: 'There were nuts on top' },
      anna.session,
    );
    // Changing the answer keeps one row.
    await t.ok(
      'checkMeal',
      { tripId, activityId: pastLunch, ok: false, note: 'Nuts on the cake' },
      anna.session,
    );
    const rows = await t.api('GET', `/classes/MealCheck`, { session: owner.session });
    expect(rows.body.results).toHaveLength(2);
    const annas = rows.body.results.find((r: { ok: boolean }) => !r.ok);
    expect(annas.note).toBe('Nuts on the cake');
    expect(Date.parse(annas.purgeAt.iso)).toBeGreaterThan(Date.parse('2027-06-20'));

    const notes = await t.api('GET', `/classes/Notification${where({ kind: 'meal_issue' })}`, {
      session: owner.session,
    });
    expect(notes.body.results).toHaveLength(1);
    expect(notes.body.results[0].payload.activityId).toBe(pastLunch);
  });

  it('is read by the member and the organizers only', async () => {
    const own = await t.api('GET', `/classes/MealCheck`, { session: anna.session });
    expect(own.body.results).toHaveLength(1);
    expect(own.body.results[0].note).toBe('Nuts on the cake');
    const bens = await t.api('GET', `/classes/MealCheck`, { session: ben.session });
    expect(bens.body.results.map((r: { ok: boolean }) => r.ok)).toEqual([true]);
    const strangers = await t.api('GET', `/classes/MealCheck`, { session: outsider.session });
    expect(strangers.body.results ?? []).toEqual([]);
  });

  it('is open only after the meal starts, for meals, for members', async () => {
    expectReason(
      await t.call('checkMeal', { tripId, activityId: laterLunch, ok: true }, anna.session),
      'MEAL_CHECK_CLOSED',
    );
    expect(
      (await t.call('checkMeal', { tripId, activityId: pastLunch, ok: true }, outsider.session))
        .code,
    ).toBe(101);
    const walk = (
      await t.ok(
        'saveActivity',
        { tripId, type: 'custom', title: { default: 'Walk' }, startAt: at(-1), config: {} },
        owner.session,
      )
    ).activityId;
    expectReason(
      await t.call('checkMeal', { tripId, activityId: walk, ok: true }, anna.session),
      'NOT_A_MEAL',
    );
  });

  it('shows the kitchen a count, never who or why', async () => {
    const partnerId = (
      await t.ok('savePartner', { tripId, type: 'restaurant', name: 'Sjökrogen' }, owner.session)
    ).partnerId;
    const { token } = await t.ok(
      'createPartnerLink',
      { partnerId, activityIds: [pastLunch], scopes: ['dietary:read'] },
      owner.session,
    );
    const view = await t.ok('partnerView', { token });
    const meal = view.activities.find((a: { id: string }) => a.id === pastLunch);
    expect(meal.mealIssues).toBe(1);
    expect(JSON.stringify(view)).not.toContain('Nuts on the cake');
  });
});

describe('shared packing items', () => {
  let speaker: string;

  it('are listed by organizers and read by every member', async () => {
    speaker = (await t.ok('savePackingItem', { tripId, title: 'A speaker' }, owner.session)).itemId;
    expect((await t.call('savePackingItem', { tripId, title: 'Snacks' }, anna.session)).code).toBe(
      119,
    );
    const rows = await t.api('GET', `/classes/PackingItem`, { session: ben.session });
    expect(rows.body.results.map((r: { title: string }) => r.title)).toEqual(['A speaker']);
    const strangers = await t.api('GET', `/classes/PackingItem`, { session: outsider.session });
    expect(strangers.body.results ?? []).toEqual([]);
  });

  it('are claimed by one member, who can give them back', async () => {
    await t.ok('claimPackingItem', { itemId: speaker, claim: true }, anna.session);
    expectReason(
      await t.call('claimPackingItem', { itemId: speaker, claim: true }, ben.session),
      'ALREADY_CLAIMED',
    );
    expect(
      (await t.call('claimPackingItem', { itemId: speaker, claim: false }, ben.session)).code,
    ).toBe(119);
    const row = await t.api('GET', `/classes/PackingItem/${speaker}`, { session: ben.session });
    expect(row.body.claimedName).toBe('Anna');
    await t.ok('claimPackingItem', { itemId: speaker, claim: false }, anna.session);
    await t.ok('claimPackingItem', { itemId: speaker, claim: true }, ben.session);
    const after = await t.api('GET', `/classes/PackingItem/${speaker}`, { session: anna.session });
    expect(after.body.claimedName).toBe('Ben');
  });

  it('are removed by organizers only', async () => {
    expect((await t.call('deletePackingItem', { itemId: speaker }, ben.session)).code).toBe(119);
    await t.ok('deletePackingItem', { itemId: speaker }, owner.session);
    const rows = await t.api('GET', `/classes/PackingItem`, { session: ben.session });
    expect(rows.body.results).toEqual([]);
  });
});

describe('safety check', () => {
  let checkId: string;

  it('is started by organizers and guides, one at a time, and reaches every member', async () => {
    expect((await t.call('startSafetyCheck', { tripId }, anna.session)).code).toBe(119);
    const before = t.mailer.outbox.length;
    checkId = (
      await t.ok('startSafetyCheck', { tripId, message: 'Fire near the hotel' }, owner.session)
    ).checkId;
    expectReason(await t.call('startSafetyCheck', { tripId }, owner.session), 'SAFETY_CHECK_OPEN');
    const mails = t.mailer.outbox.slice(before);
    expect(mails.map((m) => m.to).sort()).toEqual(['anna@example.test', 'ben@example.test']);
    expect(mails[0]!.subject).toContain('are you safe?');
    const seen = await t.api('GET', `/classes/SafetyCheck/${checkId}`, { session: ben.session });
    expect(seen.body).toMatchObject({ status: 'open', message: 'Fire near the hotel' });
  });

  it('takes answers; I need help opens a help request with the location', async () => {
    await t.ok('answerSafetyCheck', { checkId, answer: 'safe' }, ben.session);
    await t.ok(
      'answerSafetyCheck',
      { checkId, answer: 'help', location: { lat: 33.51, lng: 36.3, accuracy: 20 } },
      anna.session,
    );
    const status = await t.ok('safetyCheckStatus', { checkId }, owner.session);
    expect(status.safe.map((p: { name: string }) => p.name)).toEqual(['Ben']);
    expect(status.help[0]).toMatchObject({ name: 'Anna' });
    expect(status.help[0].requestId).toBeTruthy();
    expect(status.noAnswer).toEqual([]);
    const help = await t.api('GET', `/classes/HelpRequest/${status.help[0].requestId}`, {
      session: owner.session,
    });
    expect(help.body.location).toMatchObject({ lat: 33.51, lng: 36.3 });
  });

  it('keeps answers from other members, and the list from members', async () => {
    const bens = await t.api('GET', `/classes/SafetyAnswer`, { session: ben.session });
    expect(bens.body.results.map((a: { name: string }) => a.name)).toEqual(['Ben']);
    expect((await t.call('safetyCheckStatus', { checkId }, ben.session)).code).toBe(119);
  });

  it('closes, and then takes no answers', async () => {
    expect((await t.call('closeSafetyCheck', { checkId }, ben.session)).code).toBe(119);
    await t.ok('closeSafetyCheck', { checkId }, owner.session);
    expectReason(
      await t.call('answerSafetyCheck', { checkId, answer: 'safe' }, anna.session),
      'SAFETY_CHECK_CLOSED',
    );
    const closed = await t.api('GET', `/classes/SafetyCheck/${checkId}`, {
      session: owner.session,
    });
    expect(Date.parse(closed.body.purgeAt.iso) - Date.now()).toBeLessThan(2 * 86_400_000 + 60_000);
  });
});

describe('plan checker', () => {
  it('gives organizers the destination’s holidays within the trip, asking once per year', async () => {
    const res = await t.ok('tripHolidays', { tripId }, owner.session);
    expect(res).toMatchObject({ enabled: true, country: 'SE' });
    expect(res.holidays).toEqual([
      { date: '2027-06-19', localName: 'Testdagen', name: 'Test Day' },
    ]);
    expect(holidayCalls).toEqual(['https://holidays.test/api/v3/PublicHolidays/2027/SE']);
    await t.ok('tripHolidays', { tripId }, owner.session);
    expect(holidayCalls).toHaveLength(1);
    expect((await t.call('tripHolidays', { tripId }, anna.session)).code).toBe(119);
  });

  it('keeps dismissed findings for every organizer', async () => {
    await t.ok('dismissPlanCheck', { tripId, key: `holiday:${pastLunch}:abc` }, owner.session);
    await t.ok('dismissPlanCheck', { tripId, key: `holiday:${pastLunch}:abc` }, owner.session);
    const trip = await t.api('GET', `/classes/Trip/${tripId}`, { session: owner.session });
    expect(trip.body.planChecksDismissed).toEqual([`holiday:${pastLunch}:abc`]);
    expect(
      (await t.call('dismissPlanCheck', { tripId, key: 'holiday:x' }, anna.session)).code,
    ).toBe(119);
  });
});

describe('trip passport', () => {
  it('stamps a step during it, once, for the member alone', async () => {
    const now = (
      await t.ok(
        'saveActivity',
        {
          tripId,
          type: 'custom',
          title: { default: 'Northern lights' },
          art: 'aurora',
          startAt: at(-0.25),
          endAt: at(1),
          location: { name: 'Abisko' },
          config: {},
        },
        owner.session,
      )
    ).activityId;
    const first = await t.ok(
      'stampPassport',
      { tripId, activityId: now, source: 'here' },
      anna.session,
    );
    const again = await t.ok(
      'stampPassport',
      { tripId, activityId: now, source: 'compass' },
      anna.session,
    );
    expect(again.stampId).toBe(first.stampId);
    const mine = await t.api('GET', `/classes/PassportStamp`, { session: anna.session });
    expect(mine.body.results).toHaveLength(1);
    expect(mine.body.results[0]).toMatchObject({
      art: 'aurora',
      rare: 'aurora',
      place: 'Abisko',
      country: 'SE',
      source: 'here',
    });
    const others = await t.api('GET', `/classes/PassportStamp`, { session: owner.session });
    expect(others.body.results ?? []).toEqual([]);
  });

  it('refuses a step that is not happening, unless a to-do of it is done', async () => {
    expectReason(
      await t.call(
        'stampPassport',
        { tripId, activityId: laterLunch, source: 'here' },
        anna.session,
      ),
      'STAMP_NOT_NOW',
    );
    expectReason(
      await t.call('stampPassport', { tripId, activityId: pastLunch, source: 'todo' }, ben.session),
      'STAMP_NOT_NOW',
    );
  });

  it('takes a stamp asked for without signal at the moment it was tapped', async () => {
    // A step that ended five hours ago: too late now, but tapped during it and queued.
    const earlier = (
      await t.ok(
        'saveActivity',
        {
          tripId,
          type: 'custom',
          title: { default: 'Souq walk' },
          startAt: at(-7),
          endAt: at(-5),
          config: {},
        },
        owner.session,
      )
    ).activityId;
    expectReason(
      await t.call('stampPassport', { tripId, activityId: earlier, source: 'here' }, ben.session),
      'STAMP_NOT_NOW',
    );
    const tapped = at(-6);
    const res = await t.ok(
      'stampPassport',
      { tripId, activityId: earlier, source: 'here', at: tapped },
      ben.session,
    );
    expect(res.at).toBe(tapped);
    // A moment older than 48 hours is not believed.
    const old = (
      await t.ok(
        'saveActivity',
        {
          tripId,
          type: 'custom',
          title: { default: 'Old walk' },
          startAt: at(-60),
          endAt: at(-59),
          config: {},
        },
        owner.session,
      )
    ).activityId;
    expectReason(
      await t.call(
        'stampPassport',
        { tripId, activityId: old, source: 'here', at: at(-59.5) },
        ben.session,
      ),
      'STAMP_NOT_NOW',
    );
  });

  it('is off when the organizer turns it off', async () => {
    const trip = await t.api('GET', `/classes/Trip/${tripId}`, { session: owner.session });
    await t.ok(
      'updateTrip',
      { tripId, settings: { ...trip.body.settings, passport: false } },
      owner.session,
    );
    expectReason(
      await t.call(
        'stampPassport',
        { tripId, activityId: pastLunch, source: 'here' },
        anna.session,
      ),
      'PASSPORT_OFF',
    );
  });
});

describe('painted postcards', () => {
  let postcardId: string;
  let token: string;

  it('are sent by link and email, and the token is never stored', async () => {
    const before = t.mailer.outbox.length;
    const res = await t.ok(
      'createPostcard',
      {
        tripId,
        activityId: pastLunch,
        message: 'Greetings from the archipelago!',
        email: 'grandma@example.test',
        locale: 'sv',
      },
      anna.session,
    );
    ({ postcardId, token } = res);
    expect(res.url).toMatch(/\/sv\/postcard\/[A-Za-z0-9_-]{43}$/);
    expect(res.emailed).toBe(true);
    const mail = t.mailer.outbox.slice(before)[0]!;
    expect(mail.to).toBe('grandma@example.test');
    expect(mail.subject).toContain('Anna');
    expect(mail.text).toContain(res.url);
    const stored = await t.api('GET', '/classes/Postcard', { master: true });
    expect(JSON.stringify(stored.body)).not.toContain(token);
    expect(JSON.stringify(stored.body)).not.toContain('grandma');
  });

  it('open for anyone with the link, showing the card and nothing else', async () => {
    const view = await t.ok('postcardByToken', { token });
    expect(view).toMatchObject({
      senderName: 'Anna',
      message: 'Greetings from the archipelago!',
      art: 'meal',
      place: 'Sjökrogen',
      plateUrl: null,
      photoUrl: null,
    });
    expect(Object.keys(view).sort()).toEqual(
      [
        'art',
        'city',
        'date',
        'expiresAt',
        'message',
        'photoUrl',
        'place',
        'plateUrl',
        'senderName',
        'themeId',
      ].sort(),
    );
    expectReason(await t.call('postcardByToken', { token: 'x'.repeat(43) }), 'LINK_INVALID');
  });

  it('belong to the sender alone, who can keep or delete them', async () => {
    const others = await t.api('GET', '/classes/Postcard', { session: owner.session });
    expect(others.body.results ?? []).toEqual([]);
    const own = await t.api('GET', '/classes/Postcard', { session: anna.session });
    expect(own.body.results).toHaveLength(1);
    expect(own.body.results[0].tokenHash).toBeUndefined();
    expect((await t.call('keepPostcard', { postcardId, keep: true }, ben.session)).code).toBe(101);
    await t.ok('keepPostcard', { postcardId, keep: true }, anna.session);
    // Kept, the link outlives its 30 days.
    await t.api('PUT', `/classes/Postcard/${postcardId}`, {
      master: true,
      body: { expiresAt: { __type: 'Date', iso: '2020-01-01T00:00:00.000Z' } },
    });
    expect((await t.ok('postcardByToken', { token })).expiresAt).toBeNull();
    await t.ok('keepPostcard', { postcardId, keep: false }, anna.session);
    expectReason(await t.call('postcardByToken', { token }), 'LINK_INVALID');
    await t.ok('deletePostcard', { postcardId }, anna.session);
    expect(
      (await t.api('GET', '/classes/Postcard', { session: anna.session })).body.results,
    ).toEqual([]);
  });

  it('take only the member’s own photos, and can be turned off', async () => {
    expect(
      (
        await t.call(
          'createPostcard',
          { tripId, activityId: pastLunch, message: 'Hi', photoId: 'nope123' },
          anna.session,
        )
      ).code,
    ).toBe(119);
    const trip = await t.api('GET', `/classes/Trip/${tripId}`, { session: owner.session });
    await t.ok(
      'updateTrip',
      { tripId, settings: { ...trip.body.settings, postcards: false } },
      owner.session,
    );
    expectReason(
      await t.call(
        'createPostcard',
        { tripId, activityId: pastLunch, message: 'Hi' },
        anna.session,
      ),
      'POSTCARDS_OFF',
    );
  });
});

describe('protections found in review', () => {
  let trip2: string;
  let dinner: string;
  let danRow: string;
  let dan: TestUser;

  beforeAll(async () => {
    dan = await t.signIn('dan');
    trip2 = (
      await t.ok('createTrip', { ...sampleTrip, title: { default: 'Second trip' } }, owner.session)
    ).tripId;
    danRow = await t.join(trip2, owner, dan);
    await t.join(trip2, owner, anna);
    dinner = (
      await t.ok(
        'saveActivity',
        lunch(trip2, { startAt: at(-3), endAt: at(-2), choiceDeadline: at(-4) }),
        owner.session,
      )
    ).activityId;
  });

  it('gives organizers every meal check through an audited report, and members nothing', async () => {
    await t.ok(
      'checkMeal',
      { tripId: trip2, activityId: dinner, ok: false, note: 'Cream in the sauce' },
      dan.session,
    );
    const report = await t.ok('mealCheckReport', { tripId: trip2 }, owner.session);
    expect(report).toEqual([
      expect.objectContaining({ memberId: danRow, ok: false, note: 'Cream in the sauce' }),
    ]);
    expect((await t.call('mealCheckReport', { tripId: trip2 }, anna.session)).code).toBe(119);
    const log = await t.api(
      'GET',
      `/classes/AuditLog${where({ action: 'private.read', target: 'mealChecks' })}`,
      { master: true },
    );
    expect(log.body.results.length).toBeGreaterThan(0);
  });

  it('removes a member’s meal checks and safety answers, and frees what they claimed', async () => {
    const item = (
      await t.ok('savePackingItem', { tripId: trip2, title: 'Kubb set' }, owner.session)
    ).itemId;
    await t.ok('claimPackingItem', { itemId: item, claim: true }, dan.session);
    const check = (await t.ok('startSafetyCheck', { tripId: trip2 }, owner.session)).checkId;
    await t.ok('answerSafetyCheck', { checkId: check, answer: 'safe' }, dan.session);
    await t.ok('removeMember', { tripId: trip2, memberId: danRow }, owner.session);
    const rows = (className: string) =>
      t.api('GET', `/classes/${className}${where({ tripMember: ptr('TripMember', danRow) })}`, {
        master: true,
      });
    expect((await rows('MealCheck')).body.results).toEqual([]);
    expect((await rows('SafetyAnswer')).body.results).toEqual([]);
    const freed = await t.api('GET', `/classes/PackingItem/${item}`, { session: anna.session });
    expect(freed.body.claimedBy).toBeUndefined();
    expect(freed.body.claimedName).toBeUndefined();
    await t.ok('closeSafetyCheck', { checkId: check }, owner.session);
  });

  it('closes the meal check once the trip’s health data is purged', async () => {
    await t.api('PUT', `/classes/Trip/${trip2}`, {
      master: true,
      body: { purgedAt: { __type: 'Date', iso: new Date().toISOString() } },
    });
    expectReason(
      await t.call('checkMeal', { tripId: trip2, activityId: dinner, ok: true }, anna.session),
      'MEAL_CHECK_CLOSED',
    );
  });

  it('counts emailed postcards in the audit log, so deleting one gives no new email', async () => {
    const me = (await t.api('GET', '/users/me', { session: anna.session })).body.objectId;
    for (let i = 0; i < 10; i++)
      await t.api('POST', '/classes/AuditLog', {
        master: true,
        body: {
          actorType: 'user',
          actor: me,
          action: 'postcard.emailed',
          at: { __type: 'Date', iso: new Date().toISOString() },
        },
      });
    expectReason(
      await t.call(
        'createPostcard',
        { tripId: trip2, activityId: dinner, message: 'Hi', email: 'x@example.test' },
        anna.session,
      ),
      'TOO_MANY_POSTCARDS',
    );
    // Without email the card can still be made.
    await t.ok(
      'createPostcard',
      { tripId: trip2, activityId: dinner, message: 'Hi' },
      anna.session,
    );
  });
});

describe('the retention purge', () => {
  it('deletes the meal checks with the trip’s other health data', async () => {
    const before = await t.api('GET', `/classes/MealCheck${where({ trip: ptr('Trip', tripId) })}`, {
      master: true,
    });
    expect(before.body.results.length).toBeGreaterThan(0);
    await purgeHealthData(
      { Parse: t.server.parse, deps: t.deps } as unknown as JobContext,
      new Date('2027-12-01T00:00:00Z'),
    );
    const after = await t.api('GET', `/classes/MealCheck${where({ trip: ptr('Trip', tripId) })}`, {
      master: true,
    });
    expect(after.body.results).toEqual([]);
  });
});
