import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  expectReason,
  ptr,
  sampleTrip,
  startTestServer,
  where,
  type TestServer,
  type TestUser,
} from './harness';

/** Our map (docs/plans/shared-moments.md, section 3). */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let outsider: TestUser;
let tripId: string;
let annaRow: string;

const geo = { lat: 59.3251, lng: 18.0711 };

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna, ben, outsider] = (await Promise.all(
    ['olivia', 'anna', 'ben', 'oscar'].map((n) => t.signIn(n)),
  )) as [TestUser, TestUser, TestUser, TestUser];
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  annaRow = await t.join(tripId, owner, anna);
  await t.join(tripId, owner, ben);
});
afterAll(async () => {
  await t?.close();
});

const rows = async (className: string, user: TestUser) =>
  (
    await t.api('GET', `/classes/${className}${where({ trip: ptr('Trip', tripId) })}`, {
      session: user.session,
    })
  ).body.results ?? [];
const add = (user: TestUser, extra: object = {}) =>
  t.call('addMapPin', { tripId, geo, text: 'Best cardamom bun', ...extra }, user.session);

describe('our map', () => {
  it('takes places from every member, and shows them to the trip alone', async () => {
    const { pinId } = await t.ok(
      'addMapPin',
      { tripId, geo, text: ' Best cardamom bun ' },
      anna.session,
    );
    const [pin] = await rows('MapPin', ben);
    expect(pin).toMatchObject({
      objectId: pinId,
      geo,
      text: 'Best cardamom bun',
      tripMember: { objectId: annaRow },
    });
    expect(await rows('MapPin', outsider)).toEqual([]);
    expect((await add(outsider)).code).toBe(101);
    expect((await add(anna, { geo: { lat: 120, lng: 0 } })).status).toBe(400);
    const direct = await t.api('PUT', `/classes/MapPin/${pinId}`, {
      session: anna.session,
      body: { text: 'Changed' },
    });
    expect(direct.status).toBeGreaterThanOrEqual(400);
  });

  it('puts a pin’s photo on the wall too, under the wall’s rules', async () => {
    const picture = await sharp({
      create: { width: 320, height: 200, channels: 3, background: '#a06040' },
    })
      .jpeg()
      .toBuffer();
    const uploadId = await t.uploaded(ben.session, tripId, 'photo', picture);
    const { photoId } = await t.ok(
      'addMapPin',
      { tripId, geo, text: 'The view', uploadId },
      ben.session,
    );
    const onWall = (user: TestUser) =>
      rows('Photo', user).then((all) =>
        all.some((p: { objectId: string }) => p.objectId === photoId),
      );
    expect(await onWall(anna)).toBe(true);
    // Hidden on the wall: no picture on the map either.
    await t.ok('setPhotoHidden', { photoId, hidden: true }, owner.session);
    expect(await onWall(anna)).toBe(false);
    const urls = await t.ok('fileUrls', { className: 'Photo', ids: [photoId] }, anna.session);
    expect(JSON.stringify(urls)).not.toContain('http');
    // Another member's upload cannot be used.
    const other = await t.uploaded(anna.session, tripId, 'photo', picture);
    expect((await add(ben, { uploadId: other })).status).toBeGreaterThanOrEqual(400);
  });

  it('lets authors take back their own, and organizers any', async () => {
    const pins = await rows('MapPin', owner);
    const annas = pins.find((p: { text: string }) => p.text === 'Best cardamom bun').objectId;
    const bens = pins.find((p: { text: string }) => p.text === 'The view').objectId;
    expect((await t.call('deleteMapPin', { pinId: annas }, ben.session)).code).toBe(119);
    await t.ok('deleteMapPin', { pinId: annas }, anna.session);
    await t.ok('deleteMapPin', { pinId: bens }, owner.session);
    expect(await rows('MapPin', owner)).toEqual([]);
    // The photo stays on the wall.
    expect(await rows('Photo', owner)).toHaveLength(1);
  });

  it('can be off for a trip, goes with its member, and is kept as it is in the archive', async () => {
    await add(ben);
    const settings = (ourMap: boolean) =>
      t.ok('updateTrip', { tripId, settings: { ourMap } }, owner.session);
    await settings(false);
    expectReason(await add(anna), 'OUR_MAP_OFF');
    await settings(true);
    await add(anna);
    expect(await rows('MapPin', owner)).toHaveLength(2);
    await t.ok('removeMember', { tripId, memberId: annaRow }, owner.session);
    const [left] = await rows('MapPin', owner);
    expect(await rows('MapPin', owner)).toHaveLength(1);
    await t.ok('setTripArchived', { tripId, archived: true }, owner.session);
    expectReason(await add(ben), 'TRIP_ARCHIVED');
    expectReason(
      await t.call('deleteMapPin', { pinId: left.objectId }, ben.session),
      'TRIP_ARCHIVED',
    );
    expect(await rows('MapPin', ben)).toHaveLength(1);
  });
});
