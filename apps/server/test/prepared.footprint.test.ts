import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TripFootprint } from '@trip-organizer/shared';
import { sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/** The trip's footprint (docs/plans/well-prepared.md, section 2). */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let tripId: string;
let legId: string;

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
  const startAt = new Date(Date.parse(sampleTrip.startDate) + 9 * 3_600_000).toISOString();
  legId = (
    await t.ok(
      'saveActivity',
      {
        tripId,
        type: 'transport',
        title: { default: 'To Gothenburg' },
        startAt,
        config: {
          mode: 'coach',
          from: { name: 'Stockholm', geo: { lat: 59.3303, lng: 18.0586 } },
          to: { name: 'Gothenburg', geo: { lat: 57.7089, lng: 11.9746 } },
          travel: { group: true, rideshare: true, own: true, ownMode: 'train' },
        },
      },
      owner.session,
    )
  ).activityId;
});
afterAll(async () => {
  await t?.close();
});

const footprint = async () =>
  (await t.ok('tripFootprint', { tripId }, owner.session)) as TripFootprint;

describe('the footprint', () => {
  it('counts who goes how, and the undecided with what they get', async () => {
    await t.ok('saveChoice', { activityId: legId, value: { way: 'own' } }, anna.session);
    await t.ok(
      'saveChoice',
      { activityId: legId, value: { way: 'rideshare', drive: { seats: 3 } } },
      ben.session,
    );
    const { people, legs } = await footprint();
    expect(people).toBe(3);
    expect(legs).toHaveLength(1);
    const [leg] = legs;
    expect(leg).toMatchObject({ from: 'Stockholm', to: 'Gothenburg', undecided: 1 });
    // No route drawn yet: the straight line and a detour.
    expect(Math.round(leg!.meters! / 1000)).toBe(476);
    expect(leg!.ways.map((w) => [w.way, w.mode, w.people, w.cars])).toEqual([
      ['group', 'coach', 1, undefined],
      ['rideshare', 'car', 1, 1],
      ['own', 'train', 1, undefined],
    ]);
    // Ben drives alone: the whole car is his.
    expect(leg!.ways[1]!.kg! / leg!.ways[0]!.kg!).toBeCloseTo(0.16591 / 0.03948);
    // Numbers only: nobody is named.
    expect(JSON.stringify(legs)).not.toContain(anna.id);
  });

  it('is for organizers', async () => {
    const res = await t.call('tripFootprint', { tripId }, anna.session);
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
