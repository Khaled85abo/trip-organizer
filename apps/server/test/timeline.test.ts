import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
 * Activities, actions and choices (docs/07-data-model.md#timeline): organizers
 * build the timeline, members read it and answer, deadlines lock answers, and
 * nobody reads another member's choices.
 */
let t: TestServer;
let owner: TestUser;
let member: TestUser;
let other: TestUser;
let outsider: TestUser;
let tripId: string;
let memberRow: string;
let lunchId: string;
let menuActionId: string;

const future = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString();

beforeAll(async () => {
  t = await startTestServer();
  [owner, member, other, outsider] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('mika'),
    t.signIn('sara'),
    t.signIn('oscar'),
  ]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  memberRow = await t.join(tripId, owner, member);
  await t.join(tripId, owner, other);
  lunchId = (
    await t.ok(
      'saveActivity',
      lunch(tripId, { startAt: future(72), choiceDeadline: future(48) }),
      owner.session,
    )
  ).activityId;
  const actions = await t.api(
    'GET',
    `/classes/Action${where({ activity: ptr('Activity', lunchId) })}`,
    {
      session: member.session,
    },
  );
  menuActionId = actions.body.results[0].objectId;
});
afterAll(async () => t?.close());

describe('Activity', () => {
  it('is created by organizers with its module action', async () => {
    const actions = await t.api(
      'GET',
      `/classes/Action${where({ activity: ptr('Activity', lunchId) })}`,
      {
        session: owner.session,
      },
    );
    expect(actions.body.results).toEqual([
      expect.objectContaining({
        kind: 'choose',
        moduleKey: 'menu',
        source: 'module',
        required: true,
      }),
    ]);
  });

  it('is readable by members and invisible to outsiders', async () => {
    expect(
      (await t.api('GET', `/classes/Activity/${lunchId}`, { session: member.session })).status,
    ).toBe(200);
    expect(
      (await t.api('GET', `/classes/Activity/${lunchId}`, { session: outsider.session })).status,
    ).toBe(404);
    expect(
      (await t.api('GET', '/classes/Activity', { session: outsider.session })).body.results,
    ).toEqual([]);
  });

  it('cannot be created or edited by members', async () => {
    const res = await t.call('saveActivity', lunch(tripId), member.session);
    expect(res.status).toBe(400);
    expect(res.code).toBe(119);
    expect((await t.call('saveActivity', lunch(tripId), outsider.session)).code).toBe(101);
  });

  it('cannot be written through the REST API, not even by organizers', async () => {
    expectForbidden(
      await t.api('PUT', `/classes/Activity/${lunchId}`, {
        session: owner.session,
        body: { title: { default: 'Hacked' } },
      }),
    );
    expectForbidden(
      await t.api('POST', '/classes/Activity', {
        session: owner.session,
        body: { trip: ptr('Trip', tripId), type: 'custom', title: { default: 'x' } },
      }),
    );
    expectForbidden(await t.api('POST', '/classes/Choice', { session: member.session, body: {} }));
    expectForbidden(
      await t.api('POST', '/classes/ActionResponse', { session: member.session, body: {} }),
    );
  });

  it('validates the module config', async () => {
    const res = await t.call(
      'saveActivity',
      lunch(tripId, { config: { menuMode: 'choose', courses: 'lots' } }),
      owner.session,
    );
    expect(res.code).toBe(142);
  });

  it('keeps its type', async () => {
    const res = await t.call(
      'saveActivity',
      { ...lunch(tripId), activityId: lunchId, type: 'custom', config: {} },
      owner.session,
    );
    expect(res.code).toBe(142);
  });
});

describe('Choice', () => {
  it('lets a member choose a dish and completes their choose action', async () => {
    await t.ok(
      'saveChoice',
      {
        activityId: lunchId,
        value: { dishes: { main: 'cod' }, alcohol: 'no' },
        note: 'No sauce, please',
      },
      member.session,
    );
    const responses = await t.api('GET', '/classes/ActionResponse', { session: member.session });
    expect(responses.body.results).toEqual([
      expect.objectContaining({
        status: 'done',
        action: expect.objectContaining({ objectId: menuActionId }),
      }),
    ]);
  });

  it('refuses dishes that are not on the menu', async () => {
    const res = await t.call(
      'saveChoice',
      { activityId: lunchId, value: { dishes: { main: 'steak' }, alcohol: 'no' } },
      member.session,
    );
    expect(res.code).toBe(142);
  });

  it('is readable by the member and organizers, never by other members', async () => {
    const mine = await t.api('GET', '/classes/Choice', { session: member.session });
    expect(mine.body.results).toHaveLength(1);
    expect(
      (await t.api('GET', '/classes/Choice', { session: owner.session })).body.results,
    ).toHaveLength(1);
    expect(
      (await t.api('GET', '/classes/Choice', { session: other.session })).body.results,
    ).toEqual([]);
    expect(
      (await t.api('GET', '/classes/ActionResponse', { session: other.session })).body.results,
    ).toEqual([]);
  });

  it('cannot be made for someone else unless you organize the trip', async () => {
    const res = await t.call(
      'saveChoice',
      {
        activityId: lunchId,
        value: { dishes: { main: 'veg' }, alcohol: 'yes' },
        onBehalfOf: memberRow,
      },
      other.session,
    );
    expect(res.code).toBe(119);
  });

  it('is asked again when the dish is taken off the menu', async () => {
    const without = lunch(tripId, {
      startAt: future(72),
      choiceDeadline: future(48),
    }) as ReturnType<typeof lunch> & {
      config: { courses: { dishes: { id: string }[] }[] };
    };
    without.config.courses[0]!.dishes = without.config.courses[0]!.dishes.filter(
      (d) => d.id !== 'cod',
    );
    await t.ok('saveActivity', { ...without, activityId: lunchId }, owner.session);
    expect(
      (await t.api('GET', '/classes/Choice', { session: member.session })).body.results,
    ).toEqual([]);
    const notes = await t.api('GET', '/classes/Notification', { session: member.session });
    expect(notes.body.results.map((n: { kind: string }) => n.kind)).toContain('choose_again');
    expect(
      t.mailer.outbox.some((m) => m.to === member.email && /choose again/i.test(m.subject)),
    ).toBe(true);
    // Choose again for the tests below.
    await t.ok(
      'saveChoice',
      { activityId: lunchId, value: { dishes: { main: 'veg' }, alcohol: 'no' } },
      member.session,
    );
  });

  it('locks at the deadline, except for organizers acting for a member (logged)', async () => {
    const closed = await t.ok(
      'saveActivity',
      lunch(tripId, {
        title: { default: 'Breakfast' },
        startAt: future(10),
        choiceDeadline: future(-1),
      }),
      owner.session,
    );
    const late = await t.call(
      'saveChoice',
      { activityId: closed.activityId, value: { dishes: { main: 'veg' }, alcohol: 'no' } },
      member.session,
    );
    expectReason(late, 'DEADLINE_PASSED');
    await t.ok(
      'saveChoice',
      {
        activityId: closed.activityId,
        value: { dishes: { main: 'veg' }, alcohol: 'no' },
        onBehalfOf: memberRow,
      },
      owner.session,
    );
    const audit = await t.api('GET', `/classes/AuditLog${where({ action: 'choice.on_behalf' })}`, {
      master: true,
    });
    expect(audit.body.results).toHaveLength(1);
  });
});

describe('opt-in activities and slots', () => {
  let spaId: string;
  let rsvpActionId: string;

  beforeAll(async () => {
    spaId = (
      await t.ok(
        'saveActivity',
        {
          tripId,
          type: 'ticketed',
          title: { default: 'Spa' },
          startAt: future(80),
          participation: 'opt_in',
          capacity: 2,
          config: {
            slots: [{ id: 's1', startAt: future(81), capacity: 1 }],
            whatToBring: [{ default: 'Swimsuit' }],
          },
        },
        owner.session,
      )
    ).activityId;
    const actions = await t.api(
      'GET',
      `/classes/Action${where({ activity: ptr('Activity', spaId) })}`,
      {
        session: member.session,
      },
    );
    rsvpActionId = actions.body.results.find(
      (a: { moduleKey: string }) => a.moduleKey === 'rsvp',
    ).objectId;
  });

  it('asks only participants to choose', async () => {
    expectReason(
      await t.call('saveChoice', { activityId: spaId, value: { slotId: 's1' } }, member.session),
      'NOT_PARTICIPANT',
    );
    await t.ok(
      'completeAction',
      { actionId: rsvpActionId, value: { answer: 'yes' } },
      member.session,
    );
    await t.ok('saveChoice', { activityId: spaId, value: { slotId: 's1' } }, member.session);
  });

  it('fills slots first come, first served', async () => {
    await t.ok(
      'completeAction',
      { actionId: rsvpActionId, value: { answer: 'yes' } },
      other.session,
    );
    expectReason(
      await t.call('saveChoice', { activityId: spaId, value: { slotId: 's1' } }, other.session),
      'FULL',
    );
  });

  it('tells members how many places are booked, without saying who', async () => {
    const res = await t.ok('slotAvailability', { activityId: spaId }, other.session);
    expect(res).toEqual({ booked: { s1: 1 } });
    expect((await t.call('slotAvailability', { activityId: spaId }, outsider.session)).code).toBe(
      101,
    );
  });

  it('lets someone who holds a slot save it again (S42)', async () => {
    await t.ok('saveChoice', { activityId: spaId, value: { slotId: 's1' } }, member.session);
  });

  it('gives the last place to one of two people booking at once (S42)', async () => {
    const saunaId = (
      await t.ok(
        'saveActivity',
        {
          tripId,
          type: 'ticketed',
          title: { default: 'Sauna' },
          startAt: future(90),
          config: { slots: [{ id: 'one', startAt: future(91), capacity: 1 }] },
        },
        owner.session,
      )
    ).activityId;
    const results = await Promise.all(
      [member, other, owner].map((u) =>
        t.call('saveChoice', { activityId: saunaId, value: { slotId: 'one' } }, u.session),
      ),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.error === 'FULL')).toHaveLength(2);
    expect(await t.ok('slotAvailability', { activityId: saunaId }, member.session)).toEqual({
      booked: { one: 1 },
    });
  });

  it('enforces the activity capacity on RSVPs', async () => {
    expectReason(
      await t.call(
        'completeAction',
        { actionId: rsvpActionId, value: { answer: 'yes' } },
        owner.session,
      ),
      'FULL',
    );
  });
});

describe('Action', () => {
  it('lets organizers add a question and members answer it', async () => {
    const { actionId } = await t.ok(
      'saveAction',
      {
        tripId,
        kind: 'answer',
        title: { default: 'Shoe size for ski rental?' },
        config: { fields: [{ id: 'size', label: { default: 'Size' }, type: 'number' }] },
      },
      owner.session,
    );
    expect(
      (
        await t.call(
          'completeAction',
          { actionId, value: { answers: { size: 'big' } } },
          member.session,
        )
      ).code,
    ).toBe(142);
    await t.ok('completeAction', { actionId, value: { answers: { size: 43 } } }, member.session);
    expect(
      (
        await t.call(
          'saveAction',
          { tripId, kind: 'acknowledge', title: { default: 'x' } },
          member.session,
        )
      ).code,
    ).toBe(119);
  });

  it('acknowledges a briefing', async () => {
    const { activityId } = await t.ok(
      'saveActivity',
      {
        tripId,
        type: 'briefing',
        title: { default: 'Safety on the boat' },
        startAt: future(70),
        config: { body: { default: 'Life jackets stay on.' } },
      },
      owner.session,
    );
    const ack = await t.api(
      'GET',
      `/classes/Action${where({ activity: ptr('Activity', activityId) })}`,
      {
        session: member.session,
      },
    );
    await t.ok(
      'completeAction',
      { actionId: ack.body.results[0].objectId, value: {} },
      member.session,
    );
  });

  it('deletes an activity with everything that hangs on it', async () => {
    await t.ok('deleteActivity', { activityId: lunchId }, owner.session);
    expect((await t.api('GET', `/classes/Activity/${lunchId}`, { master: true })).status).toBe(404);
    const choices = await t.api(
      'GET',
      `/classes/Choice${where({ activity: ptr('Activity', lunchId) })}`,
      {
        master: true,
      },
    );
    expect(choices.body.results).toEqual([]);
    const actions = await t.api(
      'GET',
      `/classes/Action${where({ activity: ptr('Activity', lunchId) })}`,
      {
        master: true,
      },
    );
    expect(actions.body.results).toEqual([]);
  });
});
