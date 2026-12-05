import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lunch, sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/** The step gallery's look on an activity (docs/03-activity-modules.md#step-gallery). */
let t: TestServer;
let owner: TestUser;
let member: TestUser;
let tripId: string;

beforeAll(async () => {
  t = await startTestServer();
  [owner, member] = await Promise.all([t.signIn('olivia'), t.signIn('mika')]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  await t.join(tripId, owner, member);
});
afterAll(async () => t?.close());

describe('Activity look', () => {
  it('is stored with the activity, members read it, and removing it falls back', async () => {
    const input = lunch(tripId, { art: 'dinner' });
    const { activityId } = await t.ok('saveActivity', input, owner.session);
    const read = async () =>
      (await t.api('GET', `/classes/Activity/${activityId}`, { session: member.session })).body;
    expect((await read()).art).toBe('dinner');

    // Saved again without a look: JSON drops the undefined field.
    await t.ok('saveActivity', { ...input, art: undefined, activityId }, owner.session);
    expect((await read()).art).toBeUndefined();
  });

  it('refuses a look that is not in the gallery', async () => {
    const res = await t.call('saveActivity', lunch(tripId, { art: 'dragon' }), owner.session);
    expect(res.status).toBe(400);
    expect(res.error).toMatch(/^art:/);
  });
});
