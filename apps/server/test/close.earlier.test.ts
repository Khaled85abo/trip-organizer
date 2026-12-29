import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EarlierMenu, EarlierPartner, StepNote } from '@trip-organizer/shared';
import { lunch, sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/** What organizers carry over from earlier trips (docs/plans/close-at-hand.md, section 6). */
let t: TestServer;
let olivia: TestUser;
let anna: TestUser;
let cleo: TestUser;

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();

async function trip(owner: TestUser, title: string, startsIn: number) {
  const { tripId } = await t.ok(
    'createTrip',
    {
      ...sampleTrip,
      title: { default: title },
      startDate: at(startsIn).slice(0, 10),
      endDate: at(startsIn + 3).slice(0, 10),
      timeZone: 'UTC',
    },
    owner.session,
  );
  return tripId as string;
}
async function meal(tripId: string, days: number, over: Record<string, unknown> = {}) {
  const { activityId } = await t.ok(
    'saveActivity',
    lunch(tripId, { startAt: at(days), choiceDeadline: undefined, ...over }),
    olivia.session,
  );
  return activityId as string;
}
async function partner(tripId: string, name: string, steps: string[], email = 'krog@example.test') {
  const { partnerId } = await t.ok(
    'savePartner',
    { tripId, name, type: 'restaurant', contact: { email }, locale: 'en' },
    olivia.session,
  );
  if (steps.length) {
    // Its link, as it is left behind: one is only made while its steps are ahead.
    const { parse: Parse } = t.server;
    const link = new Parse.Object('PartnerLink', {
      trip: Parse.Object.extend('Trip').createWithoutData(tripId),
      partner: Parse.Object.extend('Partner').createWithoutData(partnerId),
      activities: steps,
      scopes: ['activity:read'],
      tokenHash: `${partnerId}-spent`,
      expiresAt: new Date(at(-10)),
    });
    await link.save(null, { useMasterKey: true });
  }
  return partnerId as string;
}
const menuOf = (dish: string) => ({
  mealKind: 'lunch',
  menuMode: 'choose',
  courses: [
    {
      id: 'main',
      title: { default: 'Main course' },
      dishes: [{ id: 'dish', name: { default: dish }, allergens: ['fish'], price: 145 }],
    },
  ],
});

beforeAll(async () => {
  t = await startTestServer();
  [olivia, anna, cleo] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('anna'),
    t.signIn('cleo'),
  ]);
});
afterAll(async () => {
  await t?.close();
});

describe('what earlier trips remember', () => {
  let first: string;
  let second: string;
  let next: string;
  let oldLunch: string;
  let newLunch: string;

  beforeAll(async () => {
    first = await trip(olivia, 'Kick-off one', -100);
    second = await trip(olivia, 'Kick-off two', -30);
    next = await trip(olivia, 'Kick-off three', 20);
    oldLunch = await meal(first, -99, { config: menuOf('Pike') });
    newLunch = await meal(second, -29, { config: menuOf('Char') });
    await partner(first, 'Sjökrogen', [oldLunch], 'old@example.test');
    await partner(second, 'SJÖKROGEN ', [newLunch], 'new@example.test');
    await partner(first, 'Hotell Fyren', []);
    await partner(first, 'Krog Ankaret', []);
    await partner(next, 'Krog Ankaret', []);
    // Anna organizes a trip Olivia only takes part in, and takes part in Olivia's.
    const annas = await trip(anna, 'Another company', -40);
    await t.ok(
      'savePartner',
      { tripId: annas, name: 'Hemliga krogen', type: 'restaurant', contact: {}, locale: 'en' },
      anna.session,
    );
    await t.join(annas, anna, olivia);
    await t.join(second, olivia, anna);
  });

  it('lists each partner once, as it was last known, without those here already', async () => {
    const rows: EarlierPartner[] = await t.ok(
      'partnersFromBefore',
      { tripId: next },
      olivia.session,
    );
    expect(rows.map((r) => [r.name.trim(), r.trips])).toEqual([
      ['SJÖKROGEN', 2],
      ['Hotell Fyren', 1],
    ]);
    expect(rows[0]).toMatchObject({
      contact: { email: 'new@example.test' },
      lastFor: { default: 'Lunch at Sjökrogen' },
    });
    expect(rows[1]!.lastFor).toBeNull();
  });

  it('keeps the last menu of each restaurant, for the organizer to check', async () => {
    const menus: EarlierMenu[] = await t.ok('menusFromBefore', { tripId: next }, olivia.session);
    expect(menus).toHaveLength(1);
    expect(menus[0]).toMatchObject({
      activityId: newLunch,
      trip: { default: 'Kick-off two' },
      mealKind: 'lunch',
    });
    expect(menus[0]!.courses[0]!.dishes[0]).toMatchObject({
      name: { default: 'Char' },
      allergens: ['fish'],
    });
  });

  it('shows a note about a step to the organizers of its trip, wherever they plan next', async () => {
    const save = (activityId: string, text: string, user = olivia) =>
      t.call('saveStepNote', { activityId, text }, user.session);
    expect((await save(oldLunch, 'Book the 10:00 slot')).status).toBe(200);
    expect((await save(oldLunch, 'Book the 11:00 slot')).status).toBe(200);
    // Not before it has begun, and not by a member.
    expect((await save(await meal(next, 21), 'Too soon')).code).toBe(142);
    expect((await save(newLunch, 'By a member', anna)).code).toBe(119);

    const notes = async (tripId: string, user = olivia): Promise<StepNote[]> =>
      t.ok('notesFromBefore', { tripId }, user.session);
    expect(await notes(next)).toEqual([
      expect.objectContaining({
        activityId: oldLunch,
        text: 'Book the 11:00 slot',
        trip: { default: 'Kick-off one' },
        place: { name: 'Sjökrogen' },
      }),
    ]);
    expect((await notes(first))[0]!.trip).toBeNull();
    // Nobody's name is in it, and no class query returns it.
    expect(JSON.stringify(await notes(next))).not.toMatch(/olivia/i);
    const query = await t.api('GET', '/classes/StepNote', { session: olivia.session });
    expect(query.body.results ?? []).toEqual([]);

    // An archived trip still takes one; an empty text takes it away.
    await t.ok('setTripArchived', { tripId: second, archived: true }, olivia.session);
    expect((await save(newLunch, 'Ask for the terrace')).status).toBe(200);
    expect(await notes(next)).toHaveLength(2);
    expect((await save(newLunch, ' ')).status).toBe(200);
    expect(await notes(next)).toHaveLength(1);
  });

  it('is for organizers, about the trips they organize', async () => {
    for (const fn of ['partnersFromBefore', 'menusFromBefore', 'notesFromBefore']) {
      expect((await t.call(fn, { tripId: second }, anna.session)).code, fn).toBe(119);
      expect((await t.call(fn, { tripId: next }, cleo.session)).code, fn).toBe(101);
      expect((await t.call(fn, { tripId: next })).status, fn).toBeGreaterThanOrEqual(400);
    }
    // A trip of their own remembers nothing of the one they only joined.
    const cleos = await trip(anna, 'Anna plans', 40);
    const seen = JSON.stringify([
      await t.ok('partnersFromBefore', { tripId: cleos }, anna.session),
      await t.ok('menusFromBefore', { tripId: cleos }, anna.session),
      await t.ok('notesFromBefore', { tripId: cleos }, anna.session),
    ]);
    expect(seen).toContain('Hemliga krogen');
    expect(seen).not.toMatch(/sjökrogen|slot/i);
  });

  it('goes with its step', async () => {
    await t.ok('deleteActivity', { activityId: oldLunch }, olivia.session);
    expect(await t.ok('notesFromBefore', { tripId: next }, olivia.session)).toEqual([]);
  });
});
