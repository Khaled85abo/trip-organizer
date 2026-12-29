import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

/** Keep my meal for later (docs/plans/shared-moments.md, section 4). */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let tripId: string;
let mealId: string;
let token: string;

const config = (extra: object = {}) => ({ ...(lunch('x').config as object), ...extra });

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna, ben] = (await Promise.all(['olivia', 'anna', 'ben'].map((n) => t.signIn(n)))) as [
    TestUser,
    TestUser,
    TestUser,
  ];
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  await t.join(tripId, owner, anna);
  await t.join(tripId, owner, ben);
  mealId = (
    await t.ok(
      'saveActivity',
      lunch(tripId, { config: config({ keepForLater: true }) }),
      owner.session,
    )
  ).activityId;
  const { partnerId } = await t.ok(
    'savePartner',
    { tripId, name: 'Sjökrogen', type: 'restaurant' },
    owner.session,
  );
  token = (
    await t.ok(
      'createPartnerLink',
      { partnerId, activityIds: [mealId], scopes: ['headcount:read'] },
      owner.session,
    )
  ).token;
});
afterAll(async () => {
  await t?.close();
});

const keep = (user: TestUser, on = true, activityId = mealId) =>
  t.call('keepMeal', { activityId, keep: on }, user.session);
const rows = async (user: TestUser) =>
  (
    await t.api('GET', `/classes/MealKeep${where({ trip: ptr('Trip', tripId) })}`, {
      session: user.session,
    })
  ).body.results ?? [];
const kitchen = async (markSeen = false) => {
  const view = await t.ok('partnerView', { token });
  if (markSeen) await t.ok('partnerAction', { token, action: 'seen' });
  return view;
};

describe('keep my meal for later', () => {
  it('is only for the member to read; the kitchen and the organizers get a number', async () => {
    expect((await kitchen(true)).activities[0].keptForLater).toBe(0);
    await t.ok('keepMeal', { activityId: mealId, keep: true }, anna.session);
    await t.ok('keepMeal', { activityId: mealId, keep: true }, anna.session);
    await t.ok('keepMeal', { activityId: mealId, keep: true }, ben.session);

    expect(await rows(anna)).toHaveLength(1);
    expect(await rows(owner)).toEqual([]);

    const view = await kitchen();
    expect(view.activities[0].keptForLater).toBe(2);
    expect(view.changes).toContainEqual({ activityId: mealId, kind: 'kept', from: 0, to: 2 });
    expect(JSON.stringify(view)).not.toContain('Anna');

    const report = await t.ok('getActivityReport', { activityId: mealId }, owner.session);
    expect(report.activity.keptForLater).toBe(2);
    expect(JSON.stringify(report.rows)).not.toMatch(/kept/i);
    // Nobody is told: it waits on the pages they already read.
    const bells = await t.api('GET', '/classes/Notification', { session: owner.session });
    expect(JSON.stringify(bells.body.results)).not.toMatch(/keep|kept/i);
  });

  it('counts only those who eat, and can be taken back', async () => {
    await t.ok('skipStep', { tripId, activityId: mealId, skip: true }, ben.session);
    expect((await kitchen()).activities[0].keptForLater).toBe(1);
    expectReason(await keep(ben), 'NOT_PARTICIPANT');
    // Coming back brings the wish back too.
    await t.ok('skipStep', { tripId, activityId: mealId, skip: false }, ben.session);
    expect((await kitchen()).activities[0].keptForLater).toBe(2);
    await t.ok('keepMeal', { activityId: mealId, keep: false }, ben.session);
    expect((await kitchen()).activities[0].keptForLater).toBe(1);
  });

  it('is there only where the organizers offer it, and until the meal starts', async () => {
    const plain = (await t.ok('saveActivity', lunch(tripId), owner.session)).activityId;
    expectReason(await keep(anna, true, plain), 'KEEP_NOT_OFFERED');
    const report = await t.ok('getActivityReport', { activityId: plain }, owner.session);
    expect(report.activity.keptForLater).toBeNull();

    const outsider = await t.signIn('oscar');
    expect((await keep(outsider)).error).toBeTruthy();

    await t.api('PUT', `/classes/Activity/${mealId}`, {
      master: true,
      body: { startAt: { __type: 'Date', iso: new Date(Date.now() - 60_000).toISOString() } },
    });
    expectReason(await keep(anna, false), 'STEP_OVER');
  });

  it('leaves with its member', async () => {
    const members = await t.api(
      'GET',
      `/classes/TripMember${where({ trip: ptr('Trip', tripId) })}`,
      { master: true },
    );
    const annaRow = members.body.results.find(
      (m: { user?: { objectId: string } }) => m.user?.objectId === anna.id,
    );
    await t.ok('removeMember', { tripId, memberId: annaRow.objectId }, owner.session);
    const left = await t.api('GET', '/classes/MealKeep', { master: true });
    expect(left.body.results).toEqual([]);
  });
});
