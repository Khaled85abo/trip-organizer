import { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { csvCell } from '../src/cloud/dashboard/dashboard';
import { sendDueDigests } from '../src/delivery/digests';
import {
  advanceTripStatuses,
  applyDeadlineFallbacks,
  purgeHealthData,
  sendDueReminders,
  type JobContext,
} from '../src/worker/jobs';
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
 * Pods, the organizer dashboard and the worker jobs: reminders, deadline
 * fallbacks, trip states and the retention purge.
 */
let t: TestServer;
let mongo: MongoClient;
let jobs: JobContext;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let tripId: string;
let annaRow: string;
let benRow: string;

const hours = (n: number) => new Date(Date.now() + n * 3600_000);
const minutes = (n: number) => new Date(Date.now() + n * 60_000);

beforeAll(async () => {
  t = await startTestServer();
  mongo = new MongoClient(t.databaseUri);
  await mongo.connect();
  jobs = {
    Parse: t.server.parse,
    db: mongo.db(),
    deps: t.deps,
  };
  [owner, anna, ben] = await Promise.all([t.signIn('olivia'), t.signIn('anna'), t.signIn('ben')]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  annaRow = await t.join(tripId, owner, anna);
  benRow = await t.join(tripId, owner, ben);
});
afterAll(async () => {
  await mongo?.close();
  await t?.close();
});

describe('pods', () => {
  let freeTimeId: string;
  let podId: string;

  beforeAll(async () => {
    freeTimeId = (
      await t.ok(
        'saveActivity',
        {
          tripId,
          type: 'free_time',
          title: { default: 'Free afternoon' },
          startAt: hours(50).toISOString(),
          config: { suggestions: [{ id: 'kayak', title: { default: 'Kayak' } }] },
        },
        owner.session,
      )
    ).activityId;
  });

  it('lets a member propose a pod and joins them to it', async () => {
    podId = (
      await t.ok(
        'savePod',
        {
          activityId: freeTimeId,
          title: 'Kayak to the lighthouse',
          capacity: 2,
          fromSuggestion: 'kayak',
        },
        anna.session,
      )
    ).podId;
    const rows = await t.api('GET', `/classes/PodMember${where({ pod: ptr('Pod', podId) })}`, {
      session: ben.session,
    });
    expect(rows.body.results).toEqual([expect.objectContaining({ status: 'in' })]);
  });

  it('puts people on the waitlist when full and moves them up when someone leaves', async () => {
    expect(await t.ok('joinPod', { podId }, ben.session)).toEqual({ status: 'in' });
    expect(await t.ok('joinPod', { podId }, owner.session)).toEqual({ status: 'waitlist' });
    await t.ok('leavePod', { podId }, anna.session);
    const rows = await t.api('GET', `/classes/PodMember${where({ pod: ptr('Pod', podId) })}`, {
      session: ben.session,
    });
    expect(rows.body.results.map((r: { status: string }) => r.status).sort()).toEqual(['in', 'in']);
    const pod = await t.api('GET', `/classes/Pod/${podId}`, { session: ben.session });
    expect(pod.body.inCount).toBe(2);
    const notes = await t.api('GET', '/classes/Notification', { session: owner.session });
    expect(notes.body.results.map((n: { kind: string }) => n.kind)).toContain('pod_promoted');
  });

  it('counts every place once, and one pod per block, when people join at once (S41)', async () => {
    const make = async (title: string) =>
      (await t.ok('savePod', { activityId: freeTimeId, title, capacity: 3 }, owner.session)).podId;
    const [first, second] = [await make('North'), await make('South')];
    // Ben joins twice in parallel, and both pods at once.
    await Promise.all([
      t.call('joinPod', { podId: first }, ben.session),
      t.call('joinPod', { podId: first }, ben.session),
      t.call('joinPod', { podId: second }, ben.session),
      t.call('joinPod', { podId: first }, ben.session),
    ]);
    const rows = await t.api(
      'GET',
      `/classes/PodMember${where({ activity: ptr('Activity', freeTimeId), tripMember: ptr('TripMember', benRow) })}`,
      { master: true },
    );
    expect(rows.body.results).toHaveLength(1);
    // Every pod's count matches its members who are in.
    for (const id of [first, second, podId]) {
      const pod = await t.api('GET', `/classes/Pod/${id}`, { master: true });
      const inRows = await t.api(
        'GET',
        `/classes/PodMember${where({ pod: ptr('Pod', id), status: 'in' })}&count=1&limit=0`,
        { master: true },
      );
      expect(pod.body.inCount ?? 0, id).toBe(inRows.body.count);
    }
  });

  it('can only be edited or removed by its creator or an organizer', async () => {
    const res = await t.call(
      'savePod',
      { activityId: freeTimeId, podId, title: 'Mine now' },
      ben.session,
    );
    expect(res.code).toBe(119);
    expect((await t.call('deletePod', { podId }, ben.session)).code).toBe(119);
    await t.ok('deletePod', { podId }, owner.session);
  });
});

describe('dashboard', () => {
  let lunchId: string;
  let menuActionId: string;

  beforeAll(async () => {
    lunchId = (
      await t.ok(
        'saveActivity',
        lunch(tripId, {
          startAt: hours(30).toISOString(),
          choiceDeadline: hours(20).toISOString(),
        }),
        owner.session,
      )
    ).activityId;
    const actions = await t.api(
      'GET',
      `/classes/Action${where({ activity: ptr('Activity', lunchId) })}`,
      {
        session: owner.session,
      },
    );
    menuActionId = actions.body.results[0].objectId;
    await t.ok(
      'saveTravelProfile',
      { dietType: 'vegan', allergies: [{ code: 'sesame', severity: 'allergy' }] },
      anna.session,
    );
    await t.ok(
      'setConsent',
      { tripId, organizers: true, partners: false, partnerNames: false },
      anna.session,
    );
    await t.ok(
      'saveChoice',
      {
        activityId: lunchId,
        value: { dishes: { main: 'veg' }, alcohol: 'no' },
        note: '=HYPERLINK("x")',
      },
      anna.session,
    );
  });

  it('is for organizers only', async () => {
    expect((await t.call('getCompletion', { tripId }, anna.session)).code).toBe(119);
  });

  it('shows completion per action and a dietary summary from consented members', async () => {
    const data = await t.ok('getCompletion', { tripId }, owner.session);
    const menu = data.actions.find((a: { id: string }) => a.id === menuActionId);
    expect(menu).toMatchObject({ audience: 3, done: 1 });
    expect(menu.missing).toHaveLength(2);
    expect(menu.missing).toContain(benRow);
    expect(data.dietary.byDiet).toEqual({ vegan: 1 });
    expect(data.dietary.byAllergen).toEqual({ sesame: { allergy: 1 } });
    expect(data.dietary.notShared).toBe(2);
    expect(data.members.find((m: { id: string }) => m.id === benRow).needs).toBeNull();
  });

  it('nudges those who have not answered, at most once an hour', async () => {
    const before = t.mailer.outbox.length;
    expect(await t.ok('nudge', { actionId: menuActionId }, owner.session)).toEqual({ nudged: 2 });
    // By email in the to-dos digest, a few minutes on (docs/plans/web-push.md, D11).
    expect(t.mailer.outbox.length).toBe(before);
    await sendDueDigests(jobs, minutes(16));
    expect(
      t.mailer.outbox
        .slice(before)
        .map((m) => m.to)
        .sort(),
    ).toEqual(['ben@example.test', 'olivia@example.test']);
    expect(t.mailer.outbox.at(-1)!.subject).toBe('Archipelago kick-off: your answers are needed');
    expectReason(
      await t.call('nudge', { actionId: menuActionId }, owner.session),
      'NUDGED_RECENTLY',
    );
  });

  it('exports a CSV that spreadsheets cannot run as formulas', async () => {
    const { csv, filename } = await t.ok(
      'exportActivityCsv',
      { activityId: lunchId },
      owner.session,
    );
    expect(filename).toBe('Lunch-at-Sjökrogen.csv');
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('sesame (allergy)');
    expect((await t.call('exportActivityCsv', { activityId: lunchId }, ben.session)).code).toBe(
      119,
    );
    expect(csvCell('+1 555')).toBe("'+1 555");
  });
});

describe('worker', () => {
  let actionId: string;

  beforeAll(async () => {
    const { activityId } = await t.ok(
      'saveActivity',
      {
        tripId,
        type: 'briefing',
        title: { default: 'Safety' },
        startAt: hours(40).toISOString(),
        choiceDeadline: hours(30).toISOString(),
        config: { body: { default: 'Read this.' } },
      },
      owner.session,
    );
    const actions = await t.api(
      'GET',
      `/classes/Action${where({ activity: ptr('Activity', activityId) })}`,
      {
        session: owner.session,
      },
    );
    actionId = actions.body.results[0].objectId;
    await t.ok('completeAction', { actionId, value: {} }, anna.session);
  });

  it('sends a deadline reminder a day before, once, to those who have not answered', async () => {
    expect((await sendDueReminders(jobs, hours(1))).sent).toBe(0);
    const before = t.mailer.outbox.length;
    const first = await sendDueReminders(jobs, hours(7));
    await sendDueDigests(jobs, minutes(16));
    const recipients = t.mailer.outbox
      .slice(before)
      .filter((m) => /your answers are needed/.test(m.subject) && /Safety/.test(m.text))
      .map((m) => m.to);
    expect(recipients).toEqual(expect.arrayContaining(['ben@example.test', 'olivia@example.test']));
    expect(recipients).not.toContain('anna@example.test');
    expect(first.sent).toBeGreaterThanOrEqual(2);
    expect((await sendDueReminders(jobs, hours(8))).sent).toBe(0);
  });

  it('closes actions at the deadline and applies their fallback', async () => {
    const { actionId: rsvp } = await t.ok(
      'saveAction',
      {
        tripId,
        kind: 'rsvp',
        title: { default: 'Join the boat tour?' },
        deadline: hours(2).toISOString(),
        fallback: { type: 'default', defaultValue: { answer: 'no' } },
      },
      owner.session,
    );
    await t.ok('completeAction', { actionId: rsvp, value: { answer: 'yes' } }, anna.session);
    await applyDeadlineFallbacks(jobs, hours(3));
    const responses = await t.api(
      'GET',
      `/classes/ActionResponse${where({ action: ptr('Action', rsvp) })}`,
      { master: true },
    );
    const bySubject = Object.fromEntries(
      responses.body.results.map((r: { subject: { objectId: string }; status: string }) => [
        r.subject.objectId,
        r.status,
      ]),
    );
    expect(bySubject[annaRow]).toBe('done');
    expect(bySubject[benRow]).toBe('defaulted');
    const action = await t.api('GET', `/classes/Action/${rsvp}`, { session: ben.session });
    expect(action.body.closedAt).toBeDefined();
    expectReason(
      await t.call('completeAction', { actionId: rsvp, value: { answer: 'yes' } }, ben.session),
      'DEADLINE_PASSED',
    );
  });

  it('moves trips through planning, live and wrapped', async () => {
    const trip = () => t.api('GET', `/classes/Trip/${tripId}`, { session: owner.session });
    expect((await trip()).body.status).toBe('planning');
    await advanceTripStatuses(jobs, new Date('2027-06-18T08:00:00Z'));
    expect((await trip()).body.status).toBe('live');
    await advanceTripStatuses(jobs, new Date('2027-06-21T08:00:00Z'));
    expect((await trip()).body.status).toBe('wrapped');
  });

  it('purges health snapshots after the retention period, and logs it', async () => {
    const row = () =>
      t.api(
        'GET',
        `/classes/TripMemberPrivate${where({ tripMember: ptr('TripMember', annaRow) })}`,
        { master: true },
      );
    expect((await row()).body.results[0].profileSnapshot).toBeDefined();
    await purgeHealthData(jobs, new Date('2027-07-10T00:00:00Z'));
    expect((await row()).body.results[0].profileSnapshot).toBeDefined();
    await purgeHealthData(jobs, new Date('2027-07-22T00:00:00Z'));
    expect((await row()).body.results[0].profileSnapshot).toBeUndefined();
    const own = await t.api('GET', '/classes/TravelProfile', { session: anna.session });
    expect(own.body.results[0].dietType).toBe('vegan');
    const log = await t.api('GET', `/classes/AuditLog${where({ action: 'purge' })}`, {
      master: true,
    });
    expect(log.body.results).toHaveLength(1);
    // Consent given after the purge no longer brings the data back.
    await t.ok(
      'setConsent',
      { tripId, organizers: true, partners: false, partnerNames: false },
      anna.session,
    );
    expect((await row()).body.results[0].profileSnapshot).toBeUndefined();
  });
});
