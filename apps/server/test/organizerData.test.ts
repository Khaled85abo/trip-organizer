import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lunch, sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/**
 * What organizers write is checked and kept small: every member reads it
 * (docs/plans/security-review-2.md, S46).
 */
let t: TestServer;
let owner: TestUser;
let tripId: string;

beforeAll(async () => {
  t = await startTestServer();
  owner = await t.signIn('olivia');
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
});
afterAll(async () => t?.close());

describe('organizer data', () => {
  it('takes a default value only with the default fallback', async () => {
    const action = (fallback: unknown) =>
      t.call(
        'saveAction',
        {
          tripId,
          kind: 'rsvp',
          title: { default: 'Boat tour?' },
          deadline: new Date(Date.now() + 3600_000).toISOString(),
          fallback,
        },
        owner.session,
      );
    expect((await action({ type: 'keep_open', defaultValue: { any: 'thing' } })).status).toBe(400);
    expect((await action({ type: 'decline', defaultValue: { answer: 'no' } })).status).toBe(400);
    expect((await action({ type: 'default', defaultValue: { answer: 'no' } })).status).toBe(200);
  });

  it('keeps only the checked fields of a trip saved over REST', async () => {
    const res = await t.api('PUT', `/classes/Trip/${tripId}`, {
      session: owner.session,
      body: { title: { default: 'Renamed', extra: 'x'.repeat(1000) } },
    });
    expect(res.status).toBe(200);
    const trip = await t.api('GET', `/classes/Trip/${tripId}`, { master: true });
    expect(trip.body.title).toEqual({ default: 'Renamed' });
  });

  it('refuses an activity too large to send to every member', async () => {
    const dish = (i: number) => ({
      id: `d${i}`,
      name: { default: `Dish ${i}` },
      description: {
        default: 'x'.repeat(1900),
        i18n: { sv: 'y'.repeat(1900), fi: 'z'.repeat(1900) },
      },
    });
    const courses = Array.from({ length: 2 }, (_, c) => ({
      id: `c${c}`,
      title: { default: `Course ${c}` },
      dishes: Array.from({ length: 25 }, (_, i) => dish(c * 100 + i)),
    }));
    const res = await t.call(
      'saveActivity',
      lunch(tripId, { config: { ...lunch(tripId).config, courses } }),
      owner.session,
    );
    expect(res.status).toBe(400);
    expect(res.error).toMatch(/too large/);
  });
});
