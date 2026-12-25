import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lunch, sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/** Facilities for access and health (docs/04-features.md#facilities-for-access-and-health). */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let mika: TestUser;
let tripId: string;

const consent = (organizers: boolean) => ({
  tripId,
  organizers,
  partners: false,
  partnerNames: false,
  shareEmergencyContact: false,
});

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna, mika] = await Promise.all([t.signIn('olivia'), t.signIn('anna'), t.signIn('mika')]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  await t.join(tripId, owner, anna);
  await t.join(tripId, owner, mika);
});
afterAll(async () => t?.close());

describe('facilities', () => {
  it('are saved with a step and read by members', async () => {
    const facilities = {
      items: [
        { kind: 'accessibleToilet', status: 'yes', distanceMeters: 40 },
        { kind: 'stepFree', status: 'limited', note: 'Ramp at the side door' },
      ],
      terrain: 'flat',
      walkMeters: 300,
    };
    const { activityId } = await t.ok('saveActivity', lunch(tripId, { facilities }), owner.session);
    const read = await t.api('GET', `/classes/Activity/${activityId}`, { session: anna.session });
    expect(read.body.facilities).toEqual(facilities);
  });

  it("keep the group's own support in the trip settings", async () => {
    const trip = await t.api('GET', `/classes/Trip/${tripId}`, { session: owner.session });
    await t.ok(
      'updateTrip',
      {
        tripId,
        settings: {
          ...trip.body.settings,
          groupSupport: [{ kind: 'defibrillator', status: 'yes', note: 'In the guide’s bag' }],
        },
      },
      owner.session,
    );
    const read = await t.api('GET', `/classes/Trip/${tripId}`, { session: mika.session });
    expect(read.body.settings.groupSupport).toEqual([
      { kind: 'defibrillator', status: 'yes', note: 'In the guide’s bag' },
    ]);
  });

  it('tell organizers how many members need what, from shared profiles only', async () => {
    await t.ok(
      'saveTravelProfile',
      { accessibility: { wheelchair: true, coldMedication: true } },
      anna.session,
    );
    await t.ok('setConsent', consent(true), anna.session);
    // Mika needs rest breaks but has not shared with the organizers: not counted.
    await t.ok('saveTravelProfile', { accessibility: { restBreaks: true } }, mika.session);
    await t.ok('setConsent', consent(false), mika.session);

    const summary = await t.ok('facilityNeeds', { tripId }, owner.session);
    // Audited, like every read of what members shared (security-review-2.md, S45).
    const audits = await t.api(
      'GET',
      `/classes/AuditLog?where=${encodeURIComponent(JSON.stringify({ action: 'private.read', target: 'facilities' }))}`,
      { master: true },
    );
    expect(audits.body.results.length).toBeGreaterThanOrEqual(1);
    expect(summary.withNeeds).toBe(1);
    expect(summary.needs).toMatchObject({ wheelchair: 1, coldMedication: 1, restBreaks: 0 });
    expect(JSON.stringify(summary)).not.toMatch(/anna|mika/i);
  });

  it('are counted for organizers only', async () => {
    const res = await t.call('facilityNeeds', { tripId }, anna.session);
    expect(res.status).toBe(400);
    expect(res.code).toBe(119);
  });
});
