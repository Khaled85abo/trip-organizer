import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ptr, sampleTrip, startTestServer, where, type TestServer, type TestUser } from './harness';

/** Answer once: the trip's questions (docs/plans/quiet-helpers.md, section 3). */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let outsider: TestUser;
let tripId: string;
let spa: string;

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna, outsider] = (await Promise.all(
    ['olivia', 'anna', 'oscar'].map((n) => t.signIn(n)),
  )) as [TestUser, TestUser, TestUser];
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  await t.join(tripId, owner, anna);
  spa = (
    await t.ok(
      'saveActivity',
      {
        tripId,
        type: 'custom',
        title: { default: 'Spa' },
        startAt: '2027-06-18T14:00:00.000Z',
        config: {},
      },
      owner.session,
    )
  ).activityId;
});
afterAll(async () => {
  await t?.close();
});

const list = async (user: TestUser) =>
  (
    await t.api('GET', `/classes/TripQuestion${where({ trip: ptr('Trip', tripId) })}`, {
      session: user.session,
    })
  ).body.results ?? [];

describe('the trip’s questions', () => {
  const towels = { question: 'Are there towels at the spa?', answer: 'Yes, two each.' };

  it('are written by organizers and read by the trip’s members alone', async () => {
    const { questionId } = await t.ok(
      'saveTripQuestion',
      { tripId, ...towels, activityId: spa },
      owner.session,
    );
    expect((await list(anna)).map((q: { answer: string }) => q.answer)).toEqual(['Yes, two each.']);
    expect(await list(outsider)).toEqual([]);
    for (const [name, params] of [
      ['saveTripQuestion', { tripId, ...towels }],
      ['deleteTripQuestion', { questionId }],
    ] as const) {
      expect((await t.call(name, params, anna.session)).code, name).toBe(119);
      expect((await t.call(name, params, outsider.session)).code, name).toBe(101);
    }
    const direct = await t.api('PUT', `/classes/TripQuestion/${questionId}`, {
      session: owner.session,
      body: { answer: 'No' },
    });
    expect(direct.status).toBeGreaterThanOrEqual(400);
  });

  it('are edited in place, and only take a step of their own trip', async () => {
    const [row] = await list(owner);
    await t.ok(
      'saveTripQuestion',
      { tripId, questionId: row.objectId, ...towels, answer: 'Yes, three each.', activityId: spa },
      owner.session,
    );
    const after = await list(anna);
    expect(after).toHaveLength(1);
    expect(after[0].answer).toBe('Yes, three each.');

    const other = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
    for (const params of [
      { tripId: other, questionId: row.objectId, ...towels },
      { tripId: other, ...towels, activityId: spa },
    ])
      expect((await t.call('saveTripQuestion', params, owner.session)).code).toBe(101);
  });

  it('outlive their step, and can be removed', async () => {
    await t.ok('deleteActivity', { activityId: spa }, owner.session);
    const [row] = await list(anna);
    expect(row.activity).toBeUndefined();
    await t.ok('deleteTripQuestion', { questionId: row.objectId }, owner.session);
    expect(await list(anna)).toEqual([]);
  });
});
