import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { builtYear, firstSentences, nameFit, plainText } from '../src/cloud/moments/wiki';
import {
  expectReason,
  ptr,
  sampleTrip,
  startTestServer,
  where,
  type TestServer,
  type TestUser,
} from './harness';

/** Stories of places (docs/plans/shared-moments.md, section 2), with Wikipedia stubbed. */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let outsider: TestUser;
let tripId: string;
let church: string;
let picture: Buffer;

const calls: URL[] = [];
let down = false;
let license = 'cc-by-sa-4.0';
/** Hosts that ask the server to wait: how often, and how many seconds. */
let busy: Record<string, { times: number; seconds: string }> = {};
const agents = new Set<string | null>();

const page = (title: string, id: string, lat: number, lng: number, description?: string) => ({
  title,
  ...(description ? { description } : {}),
  pageprops: { wikibase_item: id },
  coordinates: [{ lat, lon: lng }],
});

function wiki(url: URL): Response {
  const q = url.searchParams;
  if (down) return new Response('busy', { status: 503 });
  const wait = busy[url.hostname];
  if (wait && wait.times-- > 0)
    return new Response('slow down', { status: 429, headers: { 'retry-after': wait.seconds } });
  if (url.hostname === 'upload.wikimedia.org')
    return new Response(new Uint8Array(picture), { headers: { 'content-type': 'image/jpeg' } });
  if (url.hostname === 'www.wikidata.org')
    return Response.json({
      entities: {
        [q.get('ids')!]:
          q.get('ids') === 'Q404'
            ? { missing: '' }
            : {
                sitelinks: {
                  enwiki: { title: 'Old Church' },
                  svwiki: { title: 'Gamla kyrkan' },
                  arwiki: { title: 'الكنيسة القديمة' },
                },
                claims: {
                  P571: [
                    {
                      rank: 'normal',
                      mainsnak: {
                        datavalue: { value: { time: '+1230-00-00T00:00:00Z', precision: 9 } },
                      },
                    },
                  ],
                  P18: [{ rank: 'normal', mainsnak: { datavalue: { value: 'Old Church.jpg' } } }],
                },
              },
      },
    });
  if (url.hostname === 'commons.wikimedia.org')
    return Response.json({
      query: {
        pages: [
          {
            imageinfo: [
              {
                thumburl: 'https://upload.wikimedia.org/thumb/Old_Church.jpg',
                extmetadata: {
                  License: { value: license },
                  LicenseShortName: { value: 'CC BY-SA 4.0' },
                  LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
                  Artist: { value: '<a href="//x" onclick="y()">Maja &amp; Per</a>' },
                },
              },
            ],
          },
        ],
      },
    });
  if (q.get('generator') === 'geosearch')
    return Response.json({
      query: {
        pages: url.hostname.startsWith('sv')
          ? [page('Gamla kyrkan', 'Q1', 59.3251, 18.0711, 'kyrka i Stockholm')]
          : [
              page('Harbour Tavern', 'Q2', 59.32501, 18.07101),
              page('Old Church', 'Q1', 59.3251, 18.0711, 'church in Stockholm'),
              { title: 'No id at all', coordinates: [{ lat: 59.3, lon: 18 }] },
            ],
      },
    });
  if (q.get('generator') === 'search')
    return Response.json({
      query: {
        pages: [
          { title: 'Citadel (film)', pageprops: { wikibase_item: 'Q9' }, index: 2 },
          { title: 'Citadel', pageprops: { wikibase_item: 'Q8', disambiguation: '' }, index: 3 },
          { title: 'Old Citadel', pageprops: { wikibase_item: 'Q3' }, index: 1 },
        ],
      },
    });
  // The Arabic article does not answer: the others are kept.
  if (url.hostname.startsWith('ar')) return new Response('no', { status: 500 });
  return Response.json({
    query: { pages: [{ extract: `The church ( ) in ${url.hostname.slice(0, 2)}. It is old.` }] },
  });
}

beforeAll(async () => {
  picture = await sharp({
    create: { width: 640, height: 400, channels: 3, background: '#a06040' },
  })
    .jpeg()
    .toBuffer();
  t = await startTestServer({
    env: { PLACE_STORIES: 'on', PLACE_STORIES_CONTACT: 'https://trips.example/contact' },
    fetch: async (input, init) => {
      agents.add(new Headers(init?.headers).get('user-agent'));
      const url = new URL(String(input));
      calls.push(url);
      return wiki(url);
    },
  });
  [owner, anna, outsider] = (await Promise.all(
    ['olivia', 'anna', 'oscar'].map((n) => t.signIn(n)),
  )) as [TestUser, TestUser, TestUser];
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  await t.join(tripId, owner, anna);
  church = (await t.ok('saveActivity', step(), owner.session)).activityId;
});
afterAll(async () => {
  await t?.close();
});
beforeEach(() => {
  calls.length = 0;
  down = false;
  license = 'cc-by-sa-4.0';
  busy = {};
});

const step = (extra: Record<string, unknown> = {}) => ({
  tripId,
  type: 'custom',
  title: { default: 'Guided tour' },
  startAt: '2027-06-18T14:00:00.000Z',
  config: {},
  location: { name: 'The old church', geo: { lat: 59.325, lng: 18.071 } },
  ...extra,
});

const stories = async (user: TestUser) =>
  (
    await t.api('GET', `/classes/PlaceStory${where({ trip: ptr('Trip', tripId) })}`, {
      session: user.session,
    })
  ).body.results ?? [];

describe('finding a story', () => {
  it('asks about the position alone, and puts the article that fits the step first', async () => {
    const answer = await t.ok(
      'placeStoryOptions',
      { activityId: church, language: 'sv' },
      owner.session,
    );
    expect(answer.enabled).toBe(true);
    expect(answer.options.map((o: { wikidataId: string }) => o.wikidataId)).toEqual(['Q1', 'Q2']);
    // In the organizer's language where there is an article.
    expect(answer.options[0]).toMatchObject({
      title: 'Gamla kyrkan',
      description: 'kyrka i Stockholm',
    });
    expect(calls.map((c) => c.hostname).sort()).toEqual(['en.wikipedia.org', 'sv.wikipedia.org']);
    for (const call of calls) {
      expect(call.searchParams.get('ggscoord')).toBe('59.32500|18.07100');
      expect(decodeURIComponent(call.search)).not.toMatch(/Guided|church|olivia/i);
    }
  });

  it('searches by the organizer’s own words, for places without a position', async () => {
    const { options } = await t.ok(
      'placeStoryOptions',
      { activityId: church, language: 'en', query: 'citadel' },
      owner.session,
    );
    expect(calls.map((c) => c.searchParams.get('gsrsearch'))).toEqual(['citadel']);
    expect(options).toEqual([
      { wikidataId: 'Q3', title: 'Old Citadel', description: null, distance: null },
      { wikidataId: 'Q9', title: 'Citadel (film)', description: null, distance: null },
    ]);
  });

  it('is for organizers, and says when Wikipedia does not answer', async () => {
    const params = { activityId: church, language: 'en' };
    expect((await t.call('placeStoryOptions', params, anna.session)).code).toBe(119);
    expect((await t.call('placeStoryOptions', params, outsider.session)).code).toBe(101);
    expect(calls).toEqual([]);
    down = true;
    expectReason(await t.call('placeStoryOptions', params, owner.session), 'STORY_UNAVAILABLE');
  });

  it('never lets a language name a host', async () => {
    await t.ok('placeStoryOptions', { activityId: church, language: 'evil' }, owner.session);
    expect(calls.map((c) => c.hostname)).toEqual(['en.wikipedia.org']);
  });
});

describe('keeping a story', () => {
  it('copies words, year and picture with their credit, for the trip’s members', async () => {
    await t.ok(
      'savePlaceStory',
      { activityId: church, wikidataId: 'Q1', note: 'We sing here at noon.' },
      owner.session,
    );
    const [story] = await stories(anna);
    expect(story).toMatchObject({
      wikidataId: 'Q1',
      built: { year: 1230, decade: false },
      note: 'We sing here at noon.',
      geo: { lat: 59.325, lng: 18.071 },
      imageInfo: { contentType: 'image/webp', width: 640 },
      credit: {
        author: 'Maja & Per',
        license: 'CC BY-SA 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
        url: 'https://commons.wikimedia.org/wiki/File%3AOld_Church.jpg',
      },
    });
    expect(Object.keys(story.texts).sort()).toEqual(['en', 'sv']);
    expect(story.texts.sv).toEqual({
      title: 'Gamla kyrkan',
      text: 'The church in sv. It is old.',
      url: 'https://sv.wikipedia.org/wiki/Gamla_kyrkan',
    });
    // The storage keys stay on the server; the picture opens for members only.
    expect(story.image).toBeUndefined();
    const urls = (user: TestUser) =>
      t.ok('fileUrls', { className: 'PlaceStory', ids: [story.objectId] }, user.session);
    expect(JSON.stringify(await urls(anna))).toContain(story.objectId);
    expect(JSON.stringify(await urls(outsider))).not.toContain('http');
    expect(await stories(outsider)).toEqual([]);
  });

  it('changes the organizers’ line without asking again', async () => {
    await t.ok(
      'savePlaceStory',
      { activityId: church, wikidataId: 'Q1', note: 'We sing at one.' },
      owner.session,
    );
    expect(calls).toEqual([]);
    const all = await stories(anna);
    expect(all).toHaveLength(1);
    expect(all[0].note).toBe('We sing at one.');
    expect(all[0].imageInfo).toBeTruthy();
  });

  it('leaves out a picture that is not free, and refuses an article nobody can read', async () => {
    license = 'fair use';
    const other = (await t.ok('saveActivity', step(), owner.session)).activityId;
    await t.ok('savePlaceStory', { activityId: other, wikidataId: 'Q7' }, owner.session);
    const story = (await stories(anna)).find(
      (s: { activity: { objectId: string } }) => s.activity.objectId === other,
    );
    expect(story.texts.en.title).toBe('Old Church');
    expect(story.imageInfo).toBeUndefined();
    expect(story.credit).toBeUndefined();
    expect(calls.some((c) => c.hostname === 'upload.wikimedia.org')).toBe(false);
    expectReason(
      await t.call('savePlaceStory', { activityId: other, wikidataId: 'Q404' }, owner.session),
      'STORY_UNAVAILABLE',
    );
    await t.ok('deleteActivity', { activityId: other }, owner.session);
    expect(await stories(anna)).toHaveLength(1);
  });

  it('takes the organizers’ own words alone, on a step without a place too', async () => {
    const plain = (await t.ok('saveActivity', step({ location: undefined }), owner.session))
      .activityId;
    await t.ok(
      'savePlaceStory',
      { activityId: plain, wikidataId: null, note: 'Our first office was here.' },
      owner.session,
    );
    expect(calls).toEqual([]);
    const empty = { activityId: plain, wikidataId: null };
    expect((await t.call('savePlaceStory', empty, owner.session)).status).toBe(400);
    expect(await t.ok('deletePlaceStory', { activityId: plain }, owner.session)).toEqual({
      deleted: true,
    });
  });

  it('waits when Wikipedia asks for it, and otherwise says what is missing', async () => {
    const other = (await t.ok('saveActivity', step(), owner.session)).activityId;
    const story = async () =>
      (await stories(anna)).find(
        (s: { activity: { objectId: string } }) => s.activity.objectId === other,
      );
    const save = (refresh?: boolean) =>
      t.ok('savePlaceStory', { activityId: other, wikidataId: 'Q1', refresh }, owner.session);
    // A long wait: what came is kept, and nothing more is asked for.
    busy = { 'sv.wikipedia.org': { times: 1, seconds: '60' } };
    await save();
    expect((await story()).texts.sv).toBeUndefined();
    expect((await story()).texts.en).toBeTruthy();
    expect(await story()).toMatchObject({ incomplete: true });
    expect(calls.some((c) => c.hostname === 'commons.wikimedia.org')).toBe(false);
    // Asked again, a short wait is waited out: Swedish and the picture come too.
    busy = { 'sv.wikipedia.org': { times: 1, seconds: '0' } };
    await save(true);
    expect((await story()).texts.sv).toBeTruthy();
    expect((await story()).imageInfo).toBeTruthy();
    expect([...agents]).toEqual(['trip-organizer/1 (https://trips.example/contact)']);
    await t.ok('deleteActivity', { activityId: other }, owner.session);
  });

  it('is written by organizers alone', async () => {
    const params = { activityId: church, wikidataId: null, note: 'Mine' };
    expect((await t.call('savePlaceStory', params, anna.session)).code).toBe(119);
    expect((await t.call('deletePlaceStory', { activityId: church }, anna.session)).code).toBe(119);
    expect((await t.call('savePlaceStory', params, outsider.session)).code).toBe(101);
    const [story] = await stories(anna);
    const direct = await t.api('PUT', `/classes/PlaceStory/${story.objectId}`, {
      session: owner.session,
      body: { note: 'No' },
    });
    expect(direct.status).toBeGreaterThanOrEqual(400);
  });
});

describe('reading Wikipedia’s answers', () => {
  it('cuts an introduction at the end of a sentence', () => {
    expect(firstSentences('One two. Three four. Five six seven.', 'en', 22)).toBe(
      'One two. Three four.',
    );
    expect(firstSentences('A single very long sentence without an end', 'en', 20)).toBe(
      'A single very long…',
    );
    expect(firstSentences('Aleppo (; ) is a city.', 'en')).toBe('Aleppo is a city.');
  });

  it('knows years, decades and years before our era, and no guesses', () => {
    expect(builtYear({ time: '+1888-05-01T00:00:00Z', precision: 11 })).toEqual({
      year: 1888,
      decade: false,
    });
    expect(builtYear({ time: '+1884-00-00T00:00:00Z', precision: 8 })).toEqual({
      year: 1880,
      decade: true,
    });
    expect(builtYear({ time: '-0800-00-00T00:00:00Z', precision: 9 })?.year).toBe(-800);
    expect(builtYear({ time: '+1300-00-00T00:00:00Z', precision: 7 })).toBeNull();
    expect(builtYear(undefined)).toBeNull();
  });

  it('compares names without accents, and reads authors as text', () => {
    expect(nameFit('Café Älgen', ['cafe algen'])).toBe(1);
    expect(nameFit('Harbour Tavern', ['The old church'])).toBe(0);
    expect(plainText('<b>A &amp; B</b> &#169; <script>x</script>')).toBe('A & B © x');
  });
});
