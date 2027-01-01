import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  lunch,
  ptr,
  sampleTrip,
  startTestServer,
  where,
  type TestServer,
  type TestUser,
} from './harness';

/** Important changes that need a confirm (docs/plans/close-at-hand.md, section 2). */
let t: TestServer;
let olivia: TestUser;
let anna: TestUser;
let ben: TestUser;
let tripId: string;
let annaRow: string;
let lunchId: string;

const future = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString();
const at = { start: future(72), earlier: future(71), earliest: future(70) };

const change = (overrides: Record<string, unknown>) =>
  t.ok(
    'saveActivity',
    lunch(tripId, {
      activityId: lunchId,
      startAt: at.start,
      choiceDeadline: undefined,
      ...overrides,
    }),
    olivia.session,
  );

const asks = async (session = anna.session) =>
  (
    await t.api(
      'GET',
      `/classes/Action${where({ activity: ptr('Activity', lunchId), moduleKey: 'change' })}`,
      { session },
    )
  ).body.results as {
    objectId: string;
    config: { was: { startAt: string }; now: { startAt: string; cancelled?: boolean } };
    deadline: { iso: string };
  }[];

const missing = async (actionId: string) =>
  (
    await t.ok<{ actions: { id: string; missing: string[] }[] }>(
      'getCompletion',
      { tripId },
      olivia.session,
    )
  ).actions.find((a) => a.id === actionId)?.missing;

const news = async (user: TestUser) =>
  (
    await t.api('GET', '/classes/Notification?order=-createdAt&limit=1', {
      session: user.session,
    })
  ).body.results[0] as { kind: string; payload: Record<string, string> };

beforeAll(async () => {
  t = await startTestServer();
  [olivia, anna, ben] = await Promise.all([t.signIn('olivia'), t.signIn('anna'), t.signIn('ben')]);
  tripId = (await t.ok('createTrip', sampleTrip, olivia.session)).tripId;
  annaRow = await t.join(tripId, olivia, anna);
  await t.join(tripId, olivia, ben);
  lunchId = (
    await t.ok(
      'saveActivity',
      lunch(tripId, { startAt: at.start, choiceDeadline: undefined }),
      olivia.session,
    )
  ).activityId;
});
afterAll(async () => t?.close());

describe('a change to confirm', () => {
  it('is asked only when the organizer says so, about what members would miss', async () => {
    await change({ startAt: at.earlier });
    expect(await asks()).toEqual([]);
    expect((await news(anna)).payload.confirm).toBeUndefined();
    // Another title is no reason to ask.
    await change({ startAt: at.earlier, title: { default: 'Lunch' }, askConfirm: true });
    expect(await asks()).toEqual([]);
  });

  it('asks everyone but whoever made it, and says so in the news', async () => {
    await change({ startAt: at.start, askConfirm: true });
    const [ask] = await asks();
    expect(ask!.config.was.startAt).toBe(at.earlier);
    expect(ask!.config.now.startAt).toBe(at.start);
    expect(ask!.deadline.iso).toBe(at.earlier);
    expect(await missing(ask!.objectId)).toHaveLength(2);
    expect(await news(anna)).toMatchObject({
      kind: 'activity_changed',
      payload: { confirm: 'yes' },
    });
    const email = [...t.mailer.outbox].reverse().find((m) => m.to === anna.email);
    if (email?.subject.includes('changed'))
      expect(email.text).toContain('Please confirm that you have seen it.');

    await t.ok('completeAction', { actionId: ask!.objectId, value: {} }, anna.session);
    expect(await missing(ask!.objectId)).not.toContain(annaRow);
  });

  it('asks again after another change, without the switch', async () => {
    const [first] = await asks();
    await change({ startAt: at.earliest });
    const [second, ...more] = await asks();
    expect(more).toEqual([]);
    expect(second!.objectId).not.toBe(first!.objectId);
    expect(second!.config.was.startAt).toBe(at.start);
    expect(await missing(second!.objectId)).toContain(annaRow);
    // A yes to the first change is not a yes to this one.
    expect(
      (await t.call('completeAction', { actionId: first!.objectId, value: {} }, anna.session)).code,
    ).toBe(101);
  });

  it('can confirm a cancellation, and keeps asking when what somebody confirmed is taken back', async () => {
    await change({ startAt: at.earliest, status: 'cancelled' });
    const [cancelled] = await asks();
    expect(cancelled!.config.now.cancelled).toBe(true);
    expect((await news(ben)).payload.confirm).toBe('yes');
    await t.ok('completeAction', { actionId: cancelled!.objectId, value: {} }, anna.session);
    // As it was before the first question; Anna has confirmed something else since.
    await change({ startAt: at.earlier });
    const [again] = await asks();
    expect(again!.config.now.cancelled).toBeUndefined();
    expect(await missing(again!.objectId)).toContain(annaRow);
    expect(await news(ben)).toMatchObject({ kind: 'activity_changed' });
  });

  it('ends when it is taken back before anybody confirmed', async () => {
    const [open] = await asks();
    for (const user of [anna, ben])
      await t.ok('completeAction', { actionId: open!.objectId, value: {} }, user.session);
    // A new step, never asked about before.
    lunchId = (
      await t.ok(
        'saveActivity',
        lunch(tripId, { startAt: at.start, choiceDeadline: undefined }),
        olivia.session,
      )
    ).activityId;
    await change({ startAt: at.earlier, askConfirm: true });
    expect(await asks()).toHaveLength(1);
    await change({ startAt: at.start });
    expect(await asks()).toEqual([]);
  });

  it('goes with its step', async () => {
    await change({ startAt: at.earlier, askConfirm: true });
    expect(await asks()).toHaveLength(1);
    await t.ok('deleteActivity', { activityId: lunchId }, olivia.session);
    expect(await asks()).toEqual([]);
  });
});
