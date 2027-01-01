import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  expectForbidden,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
} from './harness';

/** The trip's soundtrack (docs/plans/in-good-company.md, section 4). */
let t: TestServer;
let olivia: TestUser;
let anna: TestUser;
let ben: TestUser;
let cleo: TestUser;
let tripId: string;

const song = (id: string, user: TestUser) =>
  t.api('GET', `/classes/Song/${id}`, { session: user.session });
const add = (title: string, artist: string | undefined, user: TestUser) =>
  t.call('addSong', { tripId, title, ...(artist ? { artist } : {}) }, user.session);

beforeAll(async () => {
  t = await startTestServer();
  [olivia, anna, ben, cleo] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('anna'),
    t.signIn('ben'),
    t.signIn('cleo'),
  ]);
  ({ tripId } = await t.ok('createTrip', sampleTrip, olivia.session));
  await t.join(tripId, olivia, anna);
  await t.join(tripId, olivia, ben);
});
afterAll(async () => {
  await t?.close();
});

describe('songs', () => {
  it('are added and loved by the group, and seen by nobody else', async () => {
    const { songId } = await t.ok(
      'addSong',
      { tripId, title: ' Dancing \n Queen ', artist: 'ABBA', note: 'For the ferry' },
      anna.session,
    );
    expect((await song(songId, ben)).body).toMatchObject({
      title: 'Dancing Queen',
      artist: 'ABBA',
      note: 'For the ferry',
    });
    expect((await song(songId, cleo)).status).toBe(404);
    expect((await add('dancing queen', undefined, ben)).error).toBe('SONG_THERE');

    expect((await t.ok('heartSong', { songId, on: true }, ben.session)).hearts).toBe(2);
    expect((await t.ok('heartSong', { songId, on: true }, ben.session)).hearts).toBe(2);
    expect((await t.ok('heartSong', { songId, on: false }, ben.session)).hearts).toBe(1);
    expect((await t.call('heartSong', { songId, on: true }, cleo.session)).code).toBe(101);

    // Nobody writes a song but through the function.
    expectForbidden(
      await t.api('PUT', `/classes/Song/${songId}`, {
        session: anna.session,
        body: { title: 'Mine' },
      }),
    );
    expect((await t.call('removeSong', { songId }, ben.session)).code).toBe(119);
    await t.ok('removeSong', { songId }, olivia.session);
    expect((await song(songId, anna)).status).toBe(404);
  });

  it('are five a member at most', async () => {
    for (let n = 1; n <= 5; n++) expect((await add(`Song ${n}`, 'Ben', ben)).code).toBeUndefined();
    expect((await add('Song 6', 'Ben', ben)).error).toBe('TOO_MANY_SONGS');
    expect((await add('Song 6', 'Ben', anna)).code).toBeUndefined();
  });

  it('go with the member who added them, and so do their hearts', async () => {
    const { songId } = await t.ok('addSong', { tripId, title: 'Waterloo' }, anna.session);
    await t.ok('heartSong', { songId, on: true }, ben.session);
    await t.ok('leaveTrip', { tripId }, ben.session);
    expect((await song(songId, anna)).body.hearts).toHaveLength(1);
    const left = (await t.api('GET', '/classes/Song?limit=100', { session: anna.session })).body
      .results as { title: string }[];
    expect(left.map((s) => s.title).sort()).toEqual(['Song 6', 'Waterloo']);
  });
});

describe('the playlist', () => {
  const playlist = async (user: TestUser) =>
    (await t.api('GET', `/classes/Trip/${tripId}`, { session: user.session })).body.playlist;

  it('is the organizers’ link to a music service, and nothing else', async () => {
    const url = 'https://open.spotify.com/playlist/37i9dQZF1DX';
    await t.ok('savePlaylist', { tripId, url: `${url}?si=who-shared-it` }, olivia.session);
    expect(await playlist(anna)).toBe(url);
    expect((await t.call('savePlaylist', { tripId, url }, anna.session)).code).toBe(119);
    for (const wrong of ['https://example.com/playlist/1', 'javascript:alert(1)'])
      expect((await t.call('savePlaylist', { tripId, url: wrong }, olivia.session)).code).toBe(142);
    // Not past the function either.
    expectForbidden(
      await t.api('PUT', `/classes/Trip/${tripId}`, {
        session: olivia.session,
        body: { playlist: 'https://example.com' },
      }),
    );
    await t.ok('savePlaylist', { tripId, url: null }, olivia.session);
    expect(await playlist(anna)).toBeUndefined();
  });
});
