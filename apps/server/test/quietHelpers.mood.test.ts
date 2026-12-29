import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  expectReason,
  ptr,
  sampleTrip,
  startTestServer,
  where,
  type TestServer,
  type TestUser,
} from './harness';

/** How are you holding up? (docs/plans/quiet-helpers.md, section 2). */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let cleo: TestUser;
let outsider: TestUser;
let tripId: string;
let annaMember: string;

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

describe('how are you holding up', () => {
  let askId: string;

  it('is asked by organizers, once a day, in the bell of everyone else', async () => {
    expect((await t.call('askMood', { tripId }, anna.session)).code).toBe(119);
    askId = (await t.ok('askMood', { tripId }, owner.session)).askId;
    expectReason(await t.call('askMood', { tripId }, owner.session), 'MOOD_ASKED');
    expect(await notes(anna, 'mood_check')).toHaveLength(1);
    expect(await notes(owner, 'mood_check')).toHaveLength(0);
  });

  it('gives organizers counts from three answers up, and only the names of those who want to talk', async () => {
    await t.ok('answerMood', { askId, mood: 'rough', talk: true }, anna.session);
    await t.ok('answerMood', { askId, mood: 'good' }, ben.session);
    const early = await t.ok('moodReport', { tripId }, owner.session);
    expect(early).toMatchObject({ open: true, today: true, answered: 2, counts: null });
    expect(early.talk).toEqual([{ memberId: annaMember, name: 'Anna' }]);

    // Changing an answer keeps one row, and asks to talk once.
    await t.ok('answerMood', { askId, mood: 'tired', talk: true }, anna.session);
    await t.ok('answerMood', { askId, mood: 'good' }, cleo.session);
    const report = await t.ok('moodReport', { tripId }, owner.session);
    expect(report.counts).toEqual({ good: 2, tired: 1, rough: 0 });
    const asked = await notes(owner, 'wants_talk');
    expect(asked).toHaveLength(1);
    expect(asked[0]!.payload.memberId).toBe(annaMember);
    expect(JSON.stringify(asked)).not.toMatch(/rough|tired/);
  });

  it('keeps a face from everyone but its member, organizers included', async () => {
    const mine = await t.api('GET', '/classes/MoodAnswer', { session: anna.session });
    expect(mine.body.results).toHaveLength(1);
    const theirs = await t.api('GET', '/classes/MoodAnswer', { session: owner.session });
    expect(theirs.body.results).toEqual([]);
    expect((await t.call('moodReport', { tripId }, ben.session)).code).toBe(119);
    expect((await t.call('answerMood', { askId, mood: 'good' }, outsider.session)).code).toBe(101);
  });

  it('closes, and then takes no answers', async () => {
    await t.api('PUT', `/classes/MoodAsk/${askId}`, {
      master: true,
      body: { closesAt: { __type: 'Date', iso: new Date(Date.now() - 1000).toISOString() } },
    });
    expectReason(await t.call('answerMood', { askId, mood: 'good' }, ben.session), 'MOOD_CLOSED');
  });
});
