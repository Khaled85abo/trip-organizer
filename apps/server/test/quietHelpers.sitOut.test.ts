import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { membersMissing } from '../src/worker/jobs';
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

/** Not today: sitting a step out (docs/plans/quiet-helpers.md, section 2). */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let cleo: TestUser;
let outsider: TestUser;
let tripId: string;
let annaMember: string;

/** An hour (UTC) some days from now: the steps of one day in Stockholm, whenever the tests run. */
const dayAt = (hour: number, days = 3) => {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

const custom = (title: string, startAt: string, extra: object = {}) => ({
  tripId,
  type: 'custom',
  title: { default: title },
  startAt,
  config: {},
  ...extra,
});
const save = async (input: object) =>
  (await t.ok('saveActivity', input, owner.session)).activityId as string;
const notes = async (user: TestUser, kind: string) =>
  (await t.api('GET', `/classes/Notification${where({ kind })}`, { session: user.session })).body
    .results as { payload: Record<string, string> }[];

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna, ben, cleo, outsider] = (await Promise.all(
    ['olivia', 'anna', 'ben', 'cleo', 'oscar'].map((n) => t.signIn(n)),
  )) as [TestUser, TestUser, TestUser, TestUser, TestUser];
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  for (const user of [anna, ben, cleo]) await t.join(tripId, owner, user);
  const roster = await t.api(
    'GET',
    `/classes/TripMember${where({ user: ptr('_User', anna.id) })}`,
    {
      session: owner.session,
    },
  );
  annaMember = roster.body.results[0].objectId;
});
afterAll(async () => {
  await t?.close();
});

describe('not today', () => {
  let meal: string;
  let hike: string;
  let dinner: string;
  let nextDay: string;

  beforeAll(async () => {
    meal = await save(lunch(tripId, { startAt: dayAt(10), choiceDeadline: dayAt(8) }));
    hike = await save(custom('Hike', dayAt(12)));
    dinner = await save(custom('Dinner', dayAt(16)));
    nextDay = await save(custom('Boat', dayAt(10, 4)));
  });

  it('takes the member out of the kitchen’s numbers and the missing answers, and back in', async () => {
    const partnerId = (
      await t.ok('savePartner', { tripId, type: 'restaurant', name: 'Sjökrogen' }, owner.session)
    ).partnerId;
    const { token } = await t.ok(
      'createPartnerLink',
      { partnerId, activityIds: [meal], scopes: ['headcount:read', 'choices:read'] },
      owner.session,
    );
    const heads = async () =>
      (await t.ok('partnerView', { token })).activities.find((a: { id: string }) => a.id === meal);
    const missing = async () =>
      (await t.ok('getCompletion', { tripId }, owner.session)).actions.find(
        (a: { activityId: string; moduleKey: string }) =>
          a.activityId === meal && a.moduleKey === 'menu',
      ).missing as string[];

    expect((await heads()).headcount).toBe(4);
    expect(await missing()).toContain(annaMember);

    await t.ok(
      'skipStep',
      { tripId, activityId: meal, skip: true, reason: 'A migraine' },
      anna.session,
    );
    const now = await heads();
    expect(now.headcount).toBe(3);
    expect(now.notChosen).toBe(3);
    expect(JSON.stringify(now)).not.toContain('migraine');
    expect(await missing()).not.toContain(annaMember);

    // The report and the reminders agree.
    const report = await t.ok('getActivityReport', { activityId: meal }, owner.session);
    expect(report.rows.find((r: { memberId: string }) => r.memberId === annaMember).attending).toBe(
      false,
    );
    const Parse = t.server.parse;
    const action = await new Parse.Query('Action')
      .equalTo('activity', Parse.Object.extend('Activity').createWithoutData(meal))
      .first({ useMasterKey: true });
    expect((await membersMissing(Parse, action!)).map((m) => m.id)).not.toContain(annaMember);

    await t.ok('skipStep', { tripId, activityId: meal, skip: false }, anna.session);
    expect((await heads()).headcount).toBe(4);
    expect(await missing()).toContain(annaMember);
  });

  it('tells the organizers who and what, once per change, never why', async () => {
    const before = (await notes(owner, 'sits_out')).length;
    await t.ok(
      'skipStep',
      { tripId, activityId: hike, skip: true, restOfDay: true, reason: 'Feverish' },
      anna.session,
    );
    await t.ok(
      'skipStep',
      { tripId, activityId: hike, skip: true, restOfDay: true, reason: 'Feverish' },
      anna.session,
    );
    const after = await notes(owner, 'sits_out');
    expect(after).toHaveLength(before + 1);
    const day = after.find((n) => n.payload.scope === 'day')!;
    expect(day.payload).toMatchObject({ activity: 'Hike', activityId: hike });
    expect(JSON.stringify(after)).not.toContain('Feverish');

    // The rest of that day, not the lunch before it and not the next day.
    const rows = (await t.api('GET', '/classes/StepSkip', { session: anna.session })).body.results;
    const steps = rows.map((r: { activity: { objectId: string } }) => r.activity.objectId);
    expect(steps.sort()).toEqual([hike, dinner].sort());
    expect(steps).not.toContain(nextDay);
  });

  it('shows the reason to organizers in an audited report only', async () => {
    const list = await t.ok('sittingOut', { tripId }, owner.session);
    expect(list.map((r: { reason: string }) => r.reason)).toEqual(['Feverish', 'Feverish']);
    const audits = await t.api('GET', `/classes/AuditLog${where({ target: 'sittingOut' })}`, {
      master: true,
    });
    expect(audits.body.results.length).toBeGreaterThan(0);
    // Not by query, whoever asks.
    const queried = await t.api('GET', '/classes/StepSkip', { session: owner.session });
    expect(queried.body.results).toHaveLength(2);
    expect(JSON.stringify(queried.body)).not.toContain('Feverish');
    // Other members see nothing at all.
    const bens = await t.api('GET', '/classes/StepSkip', { session: ben.session });
    expect(bens.body.results).toEqual([]);
    expect((await t.call('sittingOut', { tripId }, ben.session)).code).toBe(119);
    expect(
      (await t.call('skipStep', { tripId, activityId: hike, skip: true }, outsider.session)).code,
    ).toBe(101);
  });

  it('brings everyone back when the step moves to another day, not to another hour', async () => {
    const skips = async () =>
      (
        await t.api('GET', `/classes/StepSkip${where({ activity: ptr('Activity', dinner) })}`, {
          session: anna.session,
        })
      ).body.results.length;
    await save(custom('Dinner', dayAt(17), { activityId: dinner }));
    expect(await skips()).toBe(1);
    await save(custom('Dinner', dayAt(17, 5), { activityId: dinner }));
    expect(await skips()).toBe(0);
  });

  it('refuses a step that is over', async () => {
    const past = await save(
      custom('Breakfast', new Date(Date.now() - 5 * 3_600_000).toISOString()),
    );
    expectReason(
      await t.call('skipStep', { tripId, activityId: past, skip: true }, anna.session),
      'STEP_OVER',
    );
  });

  it('frees the passengers of a driver who sits the leg out', async () => {
    const leg = await save({
      tripId,
      type: 'transport',
      title: { default: 'Cars to Sandhamn' },
      startAt: dayAt(7, 6),
      choiceDeadline: dayAt(7, 5),
      config: { mode: 'bus', travel: { group: true, rideshare: true, defaultWay: 'group' } },
    });
    await t.ok(
      'saveChoice',
      { activityId: leg, value: { way: 'rideshare', drive: { seats: 3 } } },
      anna.session,
    );
    await t.ok(
      'saveChoice',
      { activityId: leg, value: { way: 'rideshare', rideWith: annaMember } },
      ben.session,
    );
    await t.ok('skipStep', { tripId, activityId: leg, skip: true }, anna.session);
    const board = await t.ok('rideBoard', { activityId: leg }, owner.session);
    expect(board.cars).toEqual([]);
    expect(await notes(ben, 'ride_changed')).toHaveLength(1);
  });
});
