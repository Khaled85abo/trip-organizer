import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  expectForbidden,
  lunch,
  ptr,
  sampleTrip,
  startTestServer,
  testImage,
  testPdf,
  where,
  type TestServer,
  type TestUser,
} from './harness';

/**
 * Photos, the documents vault, the trip cover and who's who
 * (docs/04-features.md, docs/08-privacy-and-security.md). The rule under
 * test throughout: a file is only reachable by someone who can read the
 * object it belongs to, and only Cloud Code ever attaches a file.
 */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let stranger: TestUser;
let tripId: string;
let annaRow: string;
let benRow: string;
let otherTripId: string;

const read = (className: string, id: string, user: TestUser) =>
  t.api('GET', `/classes/${className}/${id}`, { session: user.session });

const urls = async (className: string, id: string, user: TestUser) =>
  (await t.ok('fileUrls', { className, ids: [id] }, user.session)).files[id] as
    { url: string }[] | undefined;

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna, ben, stranger] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('anna'),
    t.signIn('ben'),
    t.signIn('stranger'),
  ]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  annaRow = await t.join(tripId, owner, anna);
  benRow = await t.join(tripId, owner, ben);
  otherTripId = (await t.ok('createTrip', sampleTrip, stranger.session)).tripId;
});
afterAll(async () => t?.close());

describe('photos', () => {
  let photoId: string;

  it('are added by members from their own uploads and seen by the whole trip', async () => {
    const uploadId = await t.uploaded(anna.session, tripId, 'photo');
    photoId = (await t.ok('addPhoto', { tripId, uploadId, caption: 'Sunset' }, anna.session))
      .photoId;
    expect((await read('Photo', photoId, ben)).body.caption).toBe('Sunset');
    expect(await urls('Photo', photoId, ben)).toHaveLength(1);
    expectForbidden(await read('Photo', photoId, stranger));
    expect(await urls('Photo', photoId, stranger)).toBeUndefined();
  });

  it('cannot use someone else’s upload, an upload for another purpose, or one twice', async () => {
    const annas = await t.uploaded(anna.session, tripId, 'photo');
    expect((await t.call('addPhoto', { tripId, uploadId: annas }, ben.session)).code).toBe(119);
    const avatar = await t.uploaded(anna.session, tripId, 'avatar');
    expect((await t.call('addPhoto', { tripId, uploadId: avatar }, anna.session)).code).toBe(119);
    await t.ok('addPhoto', { tripId, uploadId: annas }, anna.session);
    expect((await t.call('addPhoto', { tripId, uploadId: annas }, anna.session)).code).toBe(119);
  });

  it('only links activities of the same trip', async () => {
    const theirs = await t.ok('saveActivity', lunch(otherTripId), stranger.session);
    const uploadId = await t.uploaded(anna.session, tripId, 'photo');
    const res = await t.call(
      'addPhoto',
      { tripId, uploadId, activityId: theirs.activityId },
      anna.session,
    );
    expect(res.code).toBe(101);
  });

  it('can be re-captioned only by the uploader, and deleted by the uploader or an organizer', async () => {
    expect((await t.call('updatePhoto', { photoId, caption: 'Mine' }, ben.session)).code).toBe(119);
    await t.ok('updatePhoto', { photoId, caption: 'Golden hour' }, anna.session);
    expect((await t.call('deletePhoto', { photoId }, ben.session)).code).toBe(119);
  });

  it('hidden by an organizer, stay visible only to organizers and the uploader', async () => {
    expect((await t.call('setPhotoHidden', { photoId, hidden: true }, anna.session)).code).toBe(
      119,
    );
    await t.ok('setPhotoHidden', { photoId, hidden: true }, owner.session);
    expectForbidden(await read('Photo', photoId, ben));
    expect(await urls('Photo', photoId, ben)).toBeUndefined();
    expect((await read('Photo', photoId, anna)).status).toBe(200);
    expect((await read('Photo', photoId, owner)).status).toBe(200);
    await t.ok('setPhotoHidden', { photoId, hidden: false }, owner.session);
    expect((await read('Photo', photoId, ben)).status).toBe(200);
  });

  it('are deleted with their files', async () => {
    const stored = await t.api('GET', `/classes/Photo/${photoId}`, { master: true });
    await t.ok('deletePhoto', { photoId }, owner.session);
    expect(await t.server.files.get(stored.body.file.key)).toBeNull();
  });

  it('are never written through REST', async () => {
    const res = await t.api('POST', '/classes/Photo', {
      session: anna.session,
      body: { trip: ptr('Trip', tripId), file: { key: `trips/${otherTripId}/photo/x.webp` } },
    });
    expectForbidden(res);
  });
});

describe('documents', () => {
  it('a member files their own ticket: they and the organizers see it, others do not', async () => {
    const uploadId = await t.uploaded(anna.session, tripId, 'document', testPdf());
    const { documentId } = await t.ok(
      'saveDocument',
      { tripId, memberId: annaRow, kind: 'ticket', title: 'Ferry ticket', uploadId },
      anna.session,
    );
    expect((await read('Document', documentId, anna)).body.title).toBe('Ferry ticket');
    expect((await read('Document', documentId, owner)).status).toBe(200);
    expectForbidden(await read('Document', documentId, ben));
    expect(await urls('Document', documentId, ben)).toBeUndefined();
    expect(await urls('Document', documentId, anna)).toHaveLength(1);
  });

  it('members cannot file group documents or documents for others', async () => {
    const group = await t.call(
      'saveDocument',
      { tripId, kind: 'packing', title: 'Packing list', qrPayload: 'x' },
      anna.session,
    );
    expect(group.code).toBe(119);
    const forBen = await t.call(
      'saveDocument',
      { tripId, memberId: benRow, kind: 'ticket', title: 'Ticket', qrPayload: 'x' },
      anna.session,
    );
    expect(forBen.code).toBe(119);
  });

  it('organizers file group documents everyone sees, and codes without a file', async () => {
    const { documentId } = await t.ok(
      'saveDocument',
      { tripId, kind: 'voucher', title: 'Spa entry', qrPayload: 'SPA-2027-0042' },
      owner.session,
    );
    expect((await read('Document', documentId, ben)).body.qrPayload).toBe('SPA-2027-0042');
    expectForbidden(await read('Document', documentId, stranger));
  });

  it('organizers file personal tickets for a member, who can see but not delete them', async () => {
    const { documentId } = await t.ok(
      'saveDocument',
      { tripId, memberId: benRow, kind: 'boarding_pass', title: 'Bus seat', qrPayload: 'B-14' },
      owner.session,
    );
    expect((await read('Document', documentId, ben)).status).toBe(200);
    expectForbidden(await read('Document', documentId, anna));
    expect((await t.call('deleteDocument', { documentId }, ben.session)).code).toBe(119);
    await t.ok('deleteDocument', { documentId }, owner.session);
  });

  it('need a file or a code', async () => {
    const res = await t.call(
      'saveDocument',
      { tripId, memberId: annaRow, kind: 'other', title: 'Empty' },
      anna.session,
    );
    expect(res.code).toBe(142);
  });
});

describe('the cover photo', () => {
  it('is set by organizers only, and can lend its colour to the accent', async () => {
    const memberUpload = await t.upload(anna.session, tripId, 'cover');
    expect(memberUpload.status).toBe(403);
    const uploadId = await t.uploaded(
      owner.session,
      tripId,
      'cover',
      await testImage({ color: '#d0402a' }),
    );
    const res = await t.ok('setTripCover', { tripId, uploadId, useAccent: true }, owner.session);
    expect(res.accent).toMatch(/^#[0-9A-F]{6}$/);
    const trip = await read('Trip', tripId, anna);
    expect(trip.body.theme.accent).toBe(res.accent);
    expect(await urls('Trip', tripId, anna)).toHaveLength(1);
    // Saving the trip's settings keeps the accent; only the cover changes it.
    await t.ok(
      'updateTrip',
      { tripId, theme: { id: 'winter-aurora', mode: 'dark', accent: '#000000' } },
      owner.session,
    );
    expect((await read('Trip', tripId, anna)).body.theme).toEqual({
      id: 'winter-aurora',
      mode: 'dark',
      accent: res.accent,
    });
    expect(
      (await t.call('setTripCover', { tripId, uploadId: null }, anna.session)).code,
    ).toBeDefined();
  });

  it('shows on the invitation before sign-in', async () => {
    await t.ok('inviteMembers', { tripId, emails: ['new@example.test'] }, owner.session);
    const preview = await t.ok('getInvitationPreview', {
      token: t.inviteTokenFor('new@example.test'),
    });
    expect(preview.trip.coverUrl).toMatch(/\/media\/trips\//);
    expect((await fetch(preview.trip.coverUrl)).status).toBe(200);
  });

  it('cannot be pointed at a file through REST, even by an organizer', async () => {
    const res = await t.api('PUT', `/classes/Trip/${tripId}`, {
      session: owner.session,
      body: { coverImage: { key: `trips/${otherTripId}/cover/x.webp`, contentType: 'image/webp' } },
    });
    expectForbidden(res);
  });

  it('is removed with its file and accent', async () => {
    const before = await t.api('GET', `/classes/Trip/${tripId}`, { master: true });
    await t.ok('setTripCover', { tripId, uploadId: null }, owner.session);
    const after = await read('Trip', tripId, owner);
    expect(after.body.coverImage).toBeUndefined();
    expect(after.body.theme.accent).toBeUndefined();
    expect(await t.server.files.get(before.body.coverImage.key)).toBeNull();
  });
});

describe('signed URLs only for files of the object’s own trip', () => {
  it('ignores a key from another trip even if one got stored', async () => {
    const theirs = await t.uploaded(stranger.session, otherTripId, 'cover');
    const stored = await t.api('GET', `/classes/Upload/${theirs}`, { master: true });
    await t.api('PUT', `/classes/Trip/${tripId}`, {
      master: true,
      body: { coverImage: stored.body.file },
    });
    expect(await urls('Trip', tripId, anna)).toEqual([]);
    await t.api('PUT', `/classes/Trip/${tripId}`, {
      master: true,
      body: { coverImage: { __op: 'Delete' } },
    });
  });
});

describe("who's who", () => {
  const card = (user: TestUser, id: string) => read('TripMember', id, user);

  it('shows the card to members, and contact details only while shared', async () => {
    await t.ok(
      'saveTravelProfile',
      {
        dietType: 'none',
        allergies: [],
        intolerances: [],
        alcohol: 'yes',
        accessibility: {},
        phone: '+46 70 123 45 67',
      },
      anna.session,
    );
    await t.ok(
      'saveMyCard',
      { tripId, about: 'Kayaks, coffee', funFacts: { hometown: 'Umeå', hiddenTalent: '' } },
      anna.session,
    );
    let row = (await card(ben, annaRow)).body;
    expect(row.about).toBe('Kayaks, coffee');
    expect(row.funFacts).toEqual({ hometown: 'Umeå' });
    expect(row.contact).toBeUndefined();

    // What one likes comes from the list, once each; an empty list takes it off the card.
    await t.ok(
      'saveMyCard',
      { tripId, interests: ['climbing', 'coffee', 'climbing'] },
      anna.session,
    );
    row = (await card(ben, annaRow)).body;
    expect(row.interests).toEqual(['climbing', 'coffee']);
    expect(row.about).toBe('Kayaks, coffee');
    expect((await t.call('saveMyCard', { tripId, interests: ['gossip'] }, anna.session)).code).toBe(
      142,
    );
    await t.ok('saveMyCard', { tripId, interests: [] }, anna.session);
    expect((await card(ben, annaRow)).body.interests).toBeUndefined();

    await t.ok('saveMyCard', { tripId, shareContact: true }, anna.session);
    row = (await card(ben, annaRow)).body;
    expect(row.contact).toEqual({ email: 'anna@example.test', phone: '+46 70 123 45 67' });

    await t.ok(
      'saveTravelProfile',
      {
        dietType: 'none',
        allergies: [],
        intolerances: [],
        alcohol: 'yes',
        accessibility: {},
        phone: '+46 70 999 99 99',
      },
      anna.session,
    );
    expect((await card(ben, annaRow)).body.contact.phone).toBe('+46 70 999 99 99');

    await t.ok('saveMyCard', { tripId, shareContact: false }, anna.session);
    expect((await card(ben, annaRow)).body.contact).toBeUndefined();
    expectForbidden(await card(stranger, annaRow));
  });

  it('takes a photo, visible to members only', async () => {
    const photoUploadId = await t.uploaded(anna.session, tripId, 'avatar');
    await t.ok('saveMyCard', { tripId, photoUploadId }, anna.session);
    expect(await urls('TripMember', annaRow, ben)).toHaveLength(1);
    expect(await urls('TripMember', annaRow, stranger)).toBeUndefined();
    await t.ok('saveMyCard', { tripId, photoUploadId: null }, anna.session);
    expect(await urls('TripMember', annaRow, ben)).toEqual([]);
  });

  it('cannot be given a photo or contact details through REST', async () => {
    const res = await t.api('PUT', `/classes/TripMember/${annaRow}`, {
      session: anna.session,
      body: { avatarImage: { key: `trips/${tripId}/avatar/x.webp` } },
    });
    expectForbidden(res);
    const contact = await t.api('PUT', `/classes/TripMember/${annaRow}`, {
      session: anna.session,
      body: { contact: { phone: '+1 555' } },
    });
    expectForbidden(contact);
    const list = await t.api('GET', `/classes/TripMember${where({ trip: ptr('Trip', tripId) })}`, {
      session: ben.session,
    });
    expect(list.body.results.length).toBe(3);
  });
});
