import { bigScreenEnds, openBigScreenInputSchema } from '@trip-organizer/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  expectReason,
  lunch,
  ptr,
  sampleTrip,
  startTestServer,
  testImage,
  where,
  type TestServer,
  type TestUser,
} from './harness';

/** Big-screen links (docs/plans/shared-moments.md, section 5). */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let tripId: string;
let screenId: string;
let token: string;
let code: string;

const DAY = 86_400_000;
const day = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna] = (await Promise.all(['olivia', 'anna'].map((n) => t.signIn(n)))) as [
    TestUser,
    TestUser,
  ];
  tripId = (
    await t.ok(
      'createTrip',
      { ...sampleTrip, startDate: day(-1), endDate: day(2), timeZone: 'UTC' },
      owner.session,
    )
  ).tripId;
  await t.join(tripId, owner, anna);
});
afterAll(async () => {
  await t?.close();
});

const view = (tok = token) => t.call('bigScreenView', { token: tok });
const step = (title: string, startAt: string, extra: object = {}) =>
  t.ok(
    'saveActivity',
    lunch(tripId, {
      title: { default: title },
      startAt,
      endAt: undefined,
      choiceDeadline: undefined,
      ...extra,
    }),
    owner.session,
  );

describe('big screens', () => {
  it('are made by organizers, and kept as hashes', async () => {
    expect((await t.call('createBigScreen', { tripId, name: 'Lobby' }, anna.session)).code).toBe(
      119,
    );
    const made = await t.ok('createBigScreen', { tripId, name: 'Lobby' }, owner.session);
    ({ screenId, token, code } = made);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(code).toMatch(/^[0-9]{8}$/);

    const read = async (user: TestUser) =>
      (
        await t.api('GET', `/classes/BigScreen${where({ trip: ptr('Trip', tripId) })}`, {
          session: user.session,
        })
      ).body.results;
    expect(await read(anna)).toEqual([]);
    const [row] = await read(owner);
    expect(row).toMatchObject({ name: 'Lobby', mode: 'day' });
    expect(row).not.toHaveProperty('tokenHashes');
    expect(row).not.toHaveProperty('codeHash');
    const stored = await t.api('GET', '/classes/BigScreen', { master: true });
    expect(JSON.stringify(stored.body)).not.toContain(token);
    expect(JSON.stringify(stored.body)).not.toContain(code);
  });

  it('show today and the next day with steps, and nothing personal', async () => {
    const soon = `${day(0)}T12:00:00.000Z`;
    await step('Lunch', soon, { description: { default: 'Ask Olivia for the key' } });
    await step('Museum', `${day(2)}T09:00:00.000Z`);
    const gone = await step('Cancelled walk', soon);
    await t.api('PUT', `/classes/Activity/${gone.activityId}`, {
      master: true,
      body: { status: 'cancelled' },
    });
    const { result } = await view();
    expect(result.mode).toBe('day');
    expect(result.days.map((d: { date: string }) => d.date)).toContain(day(2));
    const titles = result.days.flatMap((d: { steps: { title: { default: string } }[] }) =>
      d.steps.map((s) => s.title.default),
    );
    expect(titles).toEqual(['Lunch', 'Museum']);
    expect(Object.keys(result.days.at(-1).steps[0]).sort()).toEqual(
      ['allDay', 'art', 'delayMinutes', 'endAt', 'id', 'place', 'startAt', 'title'].sort(),
    );
    const text = JSON.stringify(result);
    expect(text).not.toMatch(/Olivia|Anna|config|dish/i);
    expect(result.photos).toEqual([]);
  });

  it('show the photos only when an organizer chose them, never a hidden one or a caption', async () => {
    const add = async (caption: string) =>
      (
        await t.ok(
          'addPhoto',
          {
            tripId,
            uploadId: await t.uploaded(anna.session, tripId, 'photo', await testImage()),
            caption,
          },
          anna.session,
        )
      ).photoId as string;
    const shown = await add('Anna at the harbour');
    const hidden = await add('Hidden one');
    await t.ok('setPhotoHidden', { photoId: hidden, hidden: true }, owner.session);
    expect((await view()).result.photos).toEqual([]);

    expect((await t.call('updateBigScreen', { screenId, mode: 'photos' }, anna.session)).code).toBe(
      119,
    );
    await t.ok('updateBigScreen', { screenId, mode: 'photos' }, owner.session);
    const { result } = await view();
    expect(result.days).toEqual([]);
    expect(result.photos.map((p: { id: string }) => p.id)).toEqual([shown]);
    expect(JSON.stringify(result)).not.toContain('harbour');
    const image = await fetch(result.photos[0].url);
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toMatch(/^image\//);
  });

  it('give the sky behind the day without a forecast provider', async () => {
    const { result } = await t.call('bigScreenScene', { token });
    expect(result).toMatchObject({ timeZone: 'UTC', plates: [], coverUrl: null });
  });

  it('connect a TV by a number, once', async () => {
    const spaced = `${code.slice(0, 4)} ${code.slice(4)}`;
    const opened = await t.ok('openBigScreen', { code: spaced });
    expect(opened.token).not.toBe(token);
    // The TV and the copied link both work; the number does not work again.
    expect((await view(opened.token)).result.mode).toBe('photos');
    expect((await view()).result.mode).toBe('photos');
    expectReason(await t.call('openBigScreen', { code }), 'SCREEN_CODE_INVALID');

    // Connecting it anew ends both, and gives a number that runs out.
    const again = await t.ok('connectBigScreen', { screenId }, owner.session);
    expectReason(await view(), 'LINK_INVALID');
    expectReason(await view(opened.token), 'LINK_INVALID');
    await t.api('PUT', `/classes/BigScreen/${screenId}`, {
      master: true,
      body: { codeExpiresAt: { __type: 'Date', iso: new Date(Date.now() - 1000).toISOString() } },
    });
    expectReason(await t.call('openBigScreen', { code: again.code }), 'SCREEN_CODE_INVALID');
    ({ token } = again);
  });

  it('stop at five a trip, and end at once or a day after the trip', async () => {
    for (const n of [2, 3, 4, 5])
      await t.ok('createBigScreen', { tripId, name: `Screen ${n}` }, owner.session);
    expectReason(
      await t.call('createBigScreen', { tripId, name: 'Sixth' }, owner.session),
      'TOO_MANY_SCREENS',
    );
    const other = await t.ok('connectBigScreen', { screenId }, owner.session);
    const ends = (offset: number) =>
      t.api('PUT', `/classes/Trip/${tripId}`, {
        master: true,
        body: {
          endDate: { __type: 'Date', iso: new Date(Date.now() + offset * DAY).toISOString() },
        },
      });
    await ends(-1.9);
    expect((await view(other.token)).result.mode).toBe('photos');
    await ends(-2.1);
    expectReason(await view(other.token), 'LINK_INVALID');
    expectReason(await t.call('connectBigScreen', { screenId }, owner.session), 'LINK_INVALID');
    await ends(2);

    await t.ok('deleteBigScreen', { screenId }, owner.session);
    expectReason(await view(other.token), 'LINK_INVALID');
  });

  it('read a number typed in any of our digits', () => {
    expect(openBigScreenInputSchema.parse({ code: '١٢٣٤ ٥٦٧٨' }).code).toBe('12345678');
    expect(openBigScreenInputSchema.parse({ code: '۱۲۳۴-۵۶۷۸' }).code).toBe('12345678');
    expect(openBigScreenInputSchema.safeParse({ code: '1234567' }).success).toBe(false);
    expect(bigScreenEnds(new Date('2027-06-12T00:00:00Z')).toISOString()).toBe(
      '2027-06-14T00:00:00.000Z',
    );
  });
});
