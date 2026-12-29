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

/** An easier version of what a step says (docs/plans/in-good-company.md, section 3). */
let t: TestServer;
let olivia: TestUser;
let anna: TestUser;

beforeAll(async () => {
  t = await startTestServer();
  [olivia, anna] = await Promise.all([t.signIn('olivia'), t.signIn('anna')]);
});
afterAll(async () => {
  await t?.close();
});

describe('an easier version', () => {
  it('reaches the group, is no change to tell about, and can be taken away', async () => {
    const { tripId } = await t.ok('createTrip', sampleTrip, olivia.session);
    await t.join(tripId, olivia, anna);
    const step = lunch(tripId, { description: { default: 'A buffet is served outdoors.' } });
    const { activityId } = await t.ok('saveActivity', step, olivia.session);
    const changes = async () =>
      (
        await t.api(
          'GET',
          `/classes/ChangeLog${where({ activity: ptr('Activity', activityId) })}`,
          {
            session: anna.session,
          },
        )
      ).body.results.filter((c: { kind: string }) => c.kind === 'updated').length;
    const read = async () =>
      (await t.api('GET', `/classes/Activity/${activityId}`, { session: anna.session })).body;

    const easyText = { default: 'We eat outside.' };
    const before = await changes();
    await t.ok('saveActivity', { ...step, activityId, easyText }, olivia.session);
    expect((await read()).easyText).toEqual(easyText);
    expect(await changes()).toBe(before);

    await t.ok('saveActivity', { ...step, activityId }, olivia.session);
    expect((await read()).easyText).toBeUndefined();
    expect(
      (await t.call('saveActivity', { ...step, activityId, easyText }, anna.session)).code,
    ).toBe(119);
  });
});
