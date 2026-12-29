import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { advanceTripStatuses, type JobContext } from '../src/worker/jobs';
import { lunch, sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/** A step's Wi-Fi is the group's alone (docs/plans/close-at-hand.md, section 4). */
let t: TestServer;
let olivia: TestUser;
let anna: TestUser;
let cleo: TestUser;

const DAY = 86_400_000;
const day = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const wifi = { name: 'Krog Ankaret', password: 'sill&nubbe', note: 'Ask at the bar' };

/** A trip that is on now, with a lunch in an hour. */
async function tripWithWifi() {
  const { tripId } = await t.ok(
    'createTrip',
    { ...sampleTrip, startDate: day(-1), endDate: day(2), timeZone: 'UTC' },
    olivia.session,
  );
  await t.join(tripId, olivia, anna);
  const { activityId } = await t.ok(
    'saveActivity',
    lunch(tripId, {
      startAt: new Date(Date.now() + 3600_000).toISOString(),
      endAt: undefined,
      choiceDeadline: undefined,
      wifi,
    }),
    olivia.session,
  );
  return { tripId: tripId as string, activityId: activityId as string };
}
const step = (id: string, user: TestUser) =>
  t.api('GET', `/classes/Activity/${id}`, { session: user.session });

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

describe('Wi-Fi on a step', () => {
  it('reaches the group, and nobody and nothing else', async () => {
    const { tripId, activityId } = await tripWithWifi();
    expect((await step(activityId, anna)).body.wifi).toEqual(wifi);
    expect((await step(activityId, cleo)).status).toBe(404);

    const { partnerId } = await t.ok(
      'savePartner',
      { tripId, name: 'Krog Ankaret', type: 'restaurant', contact: {}, locale: 'sv' },
      olivia.session,
    );
    const { token } = await t.ok(
      'createPartnerLink',
      {
        partnerId,
        activityIds: [activityId],
        scopes: ['activity:read', 'headcount:read', 'dietary:read', 'choices:read', 'menu:write'],
      },
      olivia.session,
    );
    const screen = await t.ok('createBigScreen', { tripId, name: 'Lobby' }, olivia.session);
    for (const shown of [
      await t.ok('partnerView', { token }),
      await t.ok('bigScreenView', { token: screen.token }),
    ]) {
      const text = JSON.stringify(shown);
      expect(text).toContain(activityId);
      expect(text).not.toContain('nubbe');
      expect(text).not.toContain('Ask at the bar');
    }
  });

  it('is taken away when the organizer empties it, and is not news', async () => {
    const { tripId, activityId } = await tripWithWifi();
    const at = (await step(activityId, anna)).body.startAt.iso;
    const news = async () =>
      (await t.api('GET', '/classes/Notification?limit=1000', { session: anna.session })).body
        .results.length;
    const before = await news();
    await t.ok(
      'saveActivity',
      lunch(tripId, { activityId, startAt: at, endAt: undefined, choiceDeadline: undefined }),
      olivia.session,
    );
    expect((await step(activityId, anna)).body.wifi).toBeUndefined();
    expect(await news()).toBe(before);
  });

  it('goes when the trip is archived, by hand or by itself', async () => {
    const [byHand, byItself] = [await tripWithWifi(), await tripWithWifi()];
    await t.ok('setTripArchived', { tripId: byHand.tripId, archived: true }, olivia.session);
    expect((await step(byHand.activityId, anna)).body.wifi).toBeUndefined();
    expect((await step(byItself.activityId, anna)).body.wifi).toEqual(wifi);

    const jobs = { Parse: t.server.parse } as unknown as JobContext;
    await advanceTripStatuses(jobs, new Date(Date.now() + 4 * DAY));
    await advanceTripStatuses(jobs, new Date(Date.now() + 30 * DAY));
    const left = (await step(byItself.activityId, anna)).body;
    expect(left.wifi).toBeUndefined();
    expect(left.title.default).toBeTruthy();
  });
});
