import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  expectForbidden,
  ptr,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
} from './harness';

/**
 * Weather scene sets (docs/plans/weather-scenes.md#5-art): an organizer
 * paints the twelve plates of a city once; any trip to the same place can use
 * them. Under test: who may start, change, use and delete a set, that plates
 * are stored outside any trip and reachable through `fileUrls`, and that
 * nothing about a set is written except through Cloud functions.
 */
let t: TestServer;
let olivia: TestUser;
let anna: TestUser;
let sven: TestUser;
let stockholmTrip: string;
let sandhamnTrip: string;
let gothenburgTrip: string;
let setId: string;

const stockholm = { name: 'Stockholm', kind: 'city', geo: { lat: 59.3275, lng: 18.0543 } };
const sandhamn = { name: 'Sandhamn', kind: 'coast', geo: { lat: 59.2876, lng: 18.9116 } };
const gothenburg = { name: 'Göteborg', kind: 'city', geo: { lat: 57.7089, lng: 11.9746 } };

/** A small tall painting, coloured so replaced plates can be told apart. */
const painting = (color: string) =>
  sharp({ create: { width: 129, height: 280, channels: 3, background: color } })
    .png()
    .toBuffer();

const paint = async (user: TestUser, tripId: string, color = '#7fb0e0') =>
  t.uploaded(user.session, tripId, 'scene', await painting(color));

const stored = async () =>
  (await t.api('GET', `/classes/SceneSet/${setId}`, { master: true })).body;

const plateUrls = async (user: TestUser) =>
  (await t.ok('fileUrls', { className: 'SceneSet', ids: [setId] }, user.session)).files[setId] as
    { url: string; slot: string }[] | undefined;

beforeAll(async () => {
  t = await startTestServer();
  [olivia, anna, sven] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('anna'),
    t.signIn('sven'),
  ]);
  stockholmTrip = (
    await t.ok('createTrip', { ...sampleTrip, destination: stockholm }, olivia.session)
  ).tripId;
  await t.join(stockholmTrip, olivia, anna);
  sandhamnTrip = (await t.ok('createTrip', { ...sampleTrip, destination: sandhamn }, sven.session))
    .tripId;
  gothenburgTrip = (
    await t.ok('createTrip', { ...sampleTrip, destination: gothenburg }, sven.session)
  ).tripId;
});
afterAll(async () => t?.close());

describe('starting a set', () => {
  it('is for the trip’s organizers, who start it for its destination and use it at once', async () => {
    expect(
      (await t.call('saveSceneSet', { tripId: stockholmTrip, name: 'X' }, anna.session)).code,
    ).toBe(119);
    expect((await t.upload(anna.session, stockholmTrip, 'scene')).status).toBe(403);

    setId = (
      await t.ok('saveSceneSet', { tripId: stockholmTrip, name: 'Stockholm' }, olivia.session)
    ).setId;
    const list = await t.ok('sceneSets', { tripId: stockholmTrip }, olivia.session);
    expect(list.current).toBe(setId);
    expect(list.sets).toEqual([
      {
        id: setId,
        name: 'Stockholm',
        place: 'Stockholm',
        distanceKm: 0,
        near: true,
        plates: [],
        mine: true,
        trips: 1,
      },
    ]);
    expect((await stored()).place).toEqual({ name: 'Stockholm', geo: stockholm.geo });
  });

  it('cannot be listed by members, or by organizers of other trips through this one', async () => {
    expect((await t.call('sceneSets', { tripId: stockholmTrip }, anna.session)).code).toBe(119);
    expect((await t.call('sceneSets', { tripId: stockholmTrip }, sven.session)).code).toBe(101);
  });
});

describe('painting the plates', () => {
  it('stores each painting outside any trip, in its place', async () => {
    const uploadId = await paint(olivia, stockholmTrip);
    const res = await t.ok(
      'setScenePlate',
      { tripId: stockholmTrip, setId, plate: 'clear-day-summer', uploadId },
      olivia.session,
    );
    expect(res.plates).toEqual(['clear-day-summer']);
    const [plate] = (await stored()).plates;
    expect(plate.slot).toBe('clear-day-summer');
    expect(plate.key).toMatch(/^scenes\//);
    expect(plate.height).toBeGreaterThan(plate.width);
  });

  it('keeps every plate when several arrive at the same moment', async () => {
    // One after the other: a person may have two uploads in flight (S25).
    const a = await paint(olivia, stockholmTrip);
    const b = await paint(olivia, stockholmTrip);
    const c = await paint(olivia, stockholmTrip);
    await Promise.all(
      (
        [
          ['rain-day-green', a],
          ['fog-day', b],
          ['clear-night-green', c],
        ] as const
      ).map(([plate, uploadId]) =>
        t.ok('setScenePlate', { tripId: stockholmTrip, setId, plate, uploadId }, olivia.session),
      ),
    );
    const list = await t.ok('sceneSets', { tripId: stockholmTrip }, olivia.session);
    // In the order organizers see them, whatever order they arrived in.
    expect(list.sets[0].plates).toEqual([
      'clear-day-summer',
      'rain-day-green',
      'fog-day',
      'clear-night-green',
    ]);
  });

  it('replaces a plate and deletes the old painting', async () => {
    const before = (await stored()).plates.find((p: { slot: string }) => p.slot === 'fog-day');
    const uploadId = await paint(olivia, stockholmTrip, '#dddddd');
    await t.ok(
      'setScenePlate',
      { tripId: stockholmTrip, setId, plate: 'fog-day', uploadId },
      olivia.session,
    );
    const fog = (await stored()).plates.filter((p: { slot: string }) => p.slot === 'fog-day');
    expect(fog).toHaveLength(1);
    expect(fog[0].key).not.toBe(before.key);
    expect(await t.server.files.get(before.key)).toBeNull();
  });

  it('empties a place and deletes its painting', async () => {
    const night = (await stored()).plates.find(
      (p: { slot: string }) => p.slot === 'clear-night-green',
    );
    const res = await t.ok(
      'setScenePlate',
      { tripId: stockholmTrip, setId, plate: 'clear-night-green', uploadId: null },
      olivia.session,
    );
    expect(res.plates).not.toContain('clear-night-green');
    expect(await t.server.files.get(night.key)).toBeNull();
  });

  it('only takes the caller’s own scene uploads, once', async () => {
    const cover = await t.uploaded(olivia.session, stockholmTrip, 'cover');
    const plate = { tripId: stockholmTrip, setId, plate: 'storm-day' };
    expect(
      (await t.call('setScenePlate', { ...plate, uploadId: cover }, olivia.session)).code,
    ).toBe(119);
    const once = await paint(olivia, stockholmTrip);
    await t.ok('setScenePlate', { ...plate, uploadId: once }, olivia.session);
    expect((await t.call('setScenePlate', { ...plate, uploadId: once }, olivia.session)).code).toBe(
      119,
    );
  });
});

describe('showing the plates', () => {
  it('signs a URL per painted plate, with its place, for anyone signed in', async () => {
    const urls = await plateUrls(anna);
    expect(urls?.map((u) => u.slot)).toEqual([
      'clear-day-summer',
      'rain-day-green',
      'fog-day',
      'storm-day',
    ]);
    expect((await fetch(urls![0]!.url)).status).toBe(200);
    expect(await plateUrls(sven)).toHaveLength(4);
    expect((await t.call('fileUrls', { className: 'SceneSet', ids: [setId] })).status).not.toBe(
      200,
    );
  });

  it('are never read or written through REST', async () => {
    expectForbidden(await t.api('GET', `/classes/SceneSet/${setId}`, { session: olivia.session }));
    expectForbidden(
      await t.api('POST', '/classes/SceneSet', {
        session: olivia.session,
        body: { name: 'Mine', plates: [], createdBy: ptr('_User', olivia.id) },
      }),
    );
    expectForbidden(
      await t.api('PUT', `/classes/Trip/${stockholmTrip}`, {
        session: olivia.session,
        body: { sceneSet: ptr('SceneSet', setId) },
      }),
    );
  });
});

describe('reusing a set', () => {
  it('offers sets near the destination first, closest first, then the rest', async () => {
    const otherId = (
      await t.ok('saveSceneSet', { tripId: gothenburgTrip, name: 'Göteborg' }, sven.session)
    ).setId;
    await t.ok('setTripSceneSet', { tripId: gothenburgTrip, setId: null }, sven.session);

    const near = await t.ok('sceneSets', { tripId: sandhamnTrip }, sven.session);
    expect(near.current).toBeNull();
    expect(near.sets.map((s: { id: string }) => s.id)).toEqual([setId, otherId]);
    expect(near.sets[0]).toMatchObject({ near: true, mine: false, trips: 1 });
    expect(near.sets[0].distanceKm).toBeGreaterThan(40);
    expect(near.sets[0].distanceKm).toBeLessThan(60);
    expect(near.sets[1]).toMatchObject({ near: false, mine: true, trips: 0 });

    const far = await t.ok('sceneSets', { tripId: gothenburgTrip }, sven.session);
    expect(far.sets.map((s: { id: string }) => s.id)).toEqual([otherId, setId]);
    // Someone else's far-away set: where, how far and how often stay theirs (S44).
    expect(far.sets[1]).toMatchObject({ near: false, mine: false, place: null, trips: null });
    expect(far.sets[1].distanceKm).toBeNull();
  });

  it('lets another organizer use it as it is, but not change it', async () => {
    await t.ok('setTripSceneSet', { tripId: sandhamnTrip, setId }, sven.session);
    expect((await t.ok('sceneSets', { tripId: sandhamnTrip }, sven.session)).current).toBe(setId);
    const theirs = await paint(sven, sandhamnTrip);
    expect(
      (
        await t.call(
          'setScenePlate',
          { tripId: sandhamnTrip, setId, plate: 'snow-day-winter', uploadId: theirs },
          sven.session,
        )
      ).code,
    ).toBe(119);
    expect(
      (await t.call('saveSceneSet', { tripId: sandhamnTrip, setId, name: 'Mine' }, sven.session))
        .code,
    ).toBe(119);
    expect((await t.call('deleteSceneSet', { setId }, sven.session)).code).toBe(119);
    expect(
      (await t.call('setTripSceneSet', { tripId: sandhamnTrip, setId }, anna.session)).code,
    ).toBe(101);
  });

  it('can be renamed by the organizer who started it', async () => {
    await t.ok(
      'saveSceneSet',
      { tripId: stockholmTrip, setId, name: 'Stockholm waterfront' },
      olivia.session,
    );
    const list = await t.ok('sceneSets', { tripId: sandhamnTrip }, sven.session);
    expect(list.sets[0]).toMatchObject({ name: 'Stockholm waterfront', trips: 2 });
  });
});

describe('deleting a set', () => {
  it('removes it with its paintings, and the trips showing it go back to their cover', async () => {
    // Another organizer's trip using it no longer stops its maker (security-review-2.md, S44).
    expect((await t.call('deleteSceneSet', { setId }, sven.session)).code).toBe(119);
    const keys = (await stored()).plates.map((p: { key: string }) => p.key);
    await t.ok('deleteSceneSet', { setId }, olivia.session);
    for (const key of keys) expect(await t.server.files.get(key)).toBeNull();
    for (const trip of [stockholmTrip, sandhamnTrip]) {
      const row = await t.api('GET', `/classes/Trip/${trip}`, { master: true });
      expect(row.body.sceneSet).toBeUndefined();
    }
    expect(
      (await t.call('setTripSceneSet', { tripId: stockholmTrip, setId }, olivia.session)).code,
    ).toBe(101);
  });
});
