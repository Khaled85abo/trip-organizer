import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { notify } from '../src/cloud/notify';
import { sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/**
 * A notification reaches every recipient: a query without a limit stopped at
 * Parse's default of 100 (docs/plans/security-review-2.md, S40).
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

describe('notify', () => {
  it('reaches more than a hundred people, in-app and by email', async () => {
    const Parse = t.server.parse;
    const users = await Parse.Object.saveAll(
      Array.from({ length: 130 }, (_, i) => {
        const user = new Parse.User();
        user.set({
          username: `many-${i}`,
          password: `pw-${i}-long-enough`,
          email: `many-${i}@example.test`,
        });
        return user;
      }),
      { useMasterKey: true },
    );
    const sentBefore = t.mailer.outbox.length;
    await notify(Parse, t.deps, {
      users: users as InstanceType<typeof Parse.User>[],
      trip: Parse.Object.extend('Trip').createWithoutData(tripId),
      kind: 'activity_cancelled',
      // Within 48 hours: emailed at once, not gathered for a digest (D11).
      soon: true,
      payload: { activity: 'Lunch', trip: 'Kick-off', tripId },
      email: {
        kind: 'activityCancelled',
        path: `/trips/${tripId}`,
        params: () => ({ activity: 'Lunch', trip: 'Kick-off' }),
      },
    });
    const count = await new Parse.Query('Notification')
      .equalTo('kind', 'activity_cancelled')
      .count({ useMasterKey: true });
    expect(count).toBe(130);
    expect(t.mailer.outbox.length - sentBefore).toBe(130);
  });
});
