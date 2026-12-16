import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  expectForbidden,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
} from './harness';

/**
 * Starting trips is for the organizers an administrator lists, and the
 * administrators themselves (docs/plans/security-review.md, S11).
 */
let t: TestServer;
let admin: TestUser;
let maja: TestUser;

beforeAll(async () => {
  t = await startTestServer({ env: { ADMIN_EMAILS: 'Ada@Example.test' } });
  [admin, maja] = await Promise.all([
    t.signIn('ada', { organizer: false }),
    t.signIn('maja', { organizer: false }),
  ]);
});
afterAll(async () => t?.close());

describe('the organizers list', () => {
  it('lets an administrator start trips without being listed', async () => {
    expect(await t.ok('myAccess', {}, admin.session)).toEqual({
      canStartTrips: true,
      isAdmin: true,
    });
    expect((await t.call('createTrip', sampleTrip, admin.session)).status).toBe(200);
  });

  it('is shown and changed by administrators only', async () => {
    expect(await t.ok('myAccess', {}, maja.session)).toEqual({
      canStartTrips: false,
      isAdmin: false,
    });
    for (const [name, params] of [
      ['listOrganizers', {}],
      ['addOrganizers', { emails: [maja.email] }],
      ['removeOrganizer', { email: maja.email }],
    ] as const)
      expect((await t.call(name, params, maja.session)).code, name).toBe(119);
    expect((await t.call('createTrip', sampleTrip, maja.session)).code).toBe(119);
  });

  it('opens trips to whoever an administrator adds, and closes them again', async () => {
    const added = await t.ok(
      'addOrganizers',
      { emails: [' MAJA@example.test ', maja.email] },
      admin.session,
    );
    expect(added).toEqual({ added: [maja.email], already: [] });
    expect((await t.ok('addOrganizers', { emails: [maja.email] }, admin.session)).already).toEqual([
      maja.email,
    ]);
    const { organizers, admins } = await t.ok('listOrganizers', {}, admin.session);
    expect(admins).toEqual(['ada@example.test']);
    expect(organizers).toMatchObject([{ email: maja.email, addedBy: admin.email }]);

    const { tripId } = await t.ok('createTrip', sampleTrip, maja.session);
    await t.ok('removeOrganizer', { email: maja.email }, admin.session);
    expect((await t.call('createTrip', sampleTrip, maja.session)).code).toBe(119);
    // The trips they started stay theirs.
    expect((await t.api('GET', `/classes/Trip/${tripId}`, { session: maja.session })).status).toBe(
      200,
    );
  });

  it('is never reachable over REST', async () => {
    for (const user of [admin, maja])
      expectForbidden(await t.api('GET', '/classes/Organizer', { session: user.session }));
  });
});
