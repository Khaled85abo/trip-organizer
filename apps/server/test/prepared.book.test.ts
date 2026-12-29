import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  MAX_BOOK_PHOTOS,
  utcToZonedDate,
  zonedDateToUtc,
  type DayLine,
  type TripBook,
} from '@trip-organizer/shared';
import {
  expectReason,
  sampleTrip,
  startTestServer,
  type TestServer,
  type TestUser,
} from './harness';

/** The trip book (docs/plans/well-prepared.md, section 7). */
let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let stranger: TestUser;
let tripId: string;
const ids: Record<string, string> = {};
const zone = sampleTrip.timeZone;
const DAY = 24 * 3_600_000;
const FORBIDDEN = 119;
const NOT_FOUND = 101;

const dayAt = (offset: number) => utcToZonedDate(new Date(Date.now() + offset * DAY), zone);
const tripRow = () => new t.server.parse.Query('Trip').get(tripId, { useMasterKey: true });
/** Moves the trip: its first and last day, counted from today. */
const move = async (first: number, last: number) =>
  (await tripRow()).save(
    { startDate: zonedDateToUtc(dayAt(first), zone), endDate: zonedDateToUtc(dayAt(last), zone) },
    { useMasterKey: true },
  );
const line = (user: TestUser, day: string, text: string, named = true) =>
  t.call('saveDayLine', { tripId, day, text, named }, user.session);
const book = async (user: TestUser) =>
  (await t.ok('tripBook', { tripId }, user.session)) as TripBook;
const mine = async (user: TestUser) =>
  ((await t.ok('myDayLines', { tripId }, user.session)) as { lines: DayLine[] }).lines;

/** A photo on the wall, taken at noon some days from today. */
const photoOn = async (user: TestUser, offset: number, minute = 0) => {
  const uploadId = await t.uploaded(user.session, tripId, 'photo');
  const { photoId } = await t.ok('addPhoto', { tripId, uploadId }, user.session);
  const row = await new t.server.parse.Query('Photo').get(photoId, { useMasterKey: true });
  const noon = zonedDateToUtc(dayAt(offset), zone).getTime() + DAY / 2;
  await row.save({ takenAt: new Date(noon + minute * 60_000) }, { useMasterKey: true });
  return photoId as string;
};

beforeAll(async () => {
  t = await startTestServer();
  [owner, anna, ben, stranger] = (await Promise.all(
    ['olivia', 'anna', 'ben', 'stig'].map((n) => t.signIn(n)),
  )) as [TestUser, TestUser, TestUser, TestUser];
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  for (const user of [anna, ben]) await t.join(tripId, owner, user);
  const rows = await new t.server.parse.Query('TripMember')
    .equalTo('trip', t.server.parse.Object.extend('Trip').createWithoutData(tripId))
    .find({ useMasterKey: true });
  for (const row of rows)
    for (const [name, user] of Object.entries({ owner, anna, ben }))
      if (row.get('user').id === user.id) ids[name] = row.id!;
});
afterAll(async () => {
  await t?.close();
});

describe('a line a day', () => {
  it('is written once a day, for days of the trip so far', async () => {
    await move(-1, 3);
    await t.ok(
      'saveDayLine',
      { tripId, day: dayAt(-1), text: ' The ferry ', named: true },
      anna.session,
    );
    expect((await line(anna, dayAt(-1), 'The ferry in the fog', false)).status).toBe(200);
    expect(await mine(anna)).toEqual([
      expect.objectContaining({
        day: dayAt(-1),
        text: 'The ferry in the fog',
        named: false,
        question: 'best',
      }),
    ]);
    expect((await line(anna, dayAt(1), 'Tomorrow')).code).toBe(142);
    expect((await line(anna, dayAt(-2), 'Before')).code).toBe(142);
    expect((await line(stranger, dayAt(-1), 'Hello')).code).toBe(NOT_FOUND);
  });

  it('stays the writer’s own until the last evening', async () => {
    const early = await book(ben);
    expect(early.open).toBe(false);
    expect(early.days.flatMap((d) => d.lines)).toEqual([]);
    expect((await book(anna)).days[0]!.lines).toHaveLength(1);
    expect((await book(owner)).days.flatMap((d) => d.lines)).toEqual([]);
  });

  it('then reads for everyone, signed only by those who want it', async () => {
    await move(-3, -1);
    await t.ok('deleteDayLine', { lineId: (await mine(anna))[0]!.id }, anna.session);
    expect((await line(anna, dayAt(-3), 'The ferry in the fog', false)).status).toBe(200);
    expect((await line(ben, dayAt(-3), 'Waffles!')).status).toBe(200);
    const { open, days } = await book(owner);
    expect(open).toBe(true);
    expect(days.map((d) => d.question)).toEqual(['best', 'laugh', 'surprise']);
    expect(days[0]!.lines.map((l) => [l.text, l.name, l.mine])).toEqual([
      ['The ferry in the fog', null, false],
      ['Waffles!', 'Ben', false],
    ]);
  });

  it('can be left out by organizers, and taken back by its writer alone', async () => {
    const lineId = (await mine(ben))[0]!.id;
    expect((await t.call('leaveOutOfBook', { lineId, out: true }, anna.session)).code).toBe(
      FORBIDDEN,
    );
    await t.ok('leaveOutOfBook', { lineId, out: true }, owner.session);
    expect((await book(anna)).days[0]!.lines.map((l) => l.text)).toEqual(['The ferry in the fog']);
    expect((await book(ben)).days[0]!.lines.find((l) => l.mine)!.out).toBe(true);
    expect((await t.call('deleteDayLine', { lineId }, owner.session)).code).toBe(NOT_FOUND);
    await t.ok('deleteDayLine', { lineId }, ben.session);
    expect(await mine(ben)).toEqual([]);
  });
});

describe('the photos', () => {
  let photos: string[];

  it('are the day’s with the most hearts, one from each member', async () => {
    photos = [];
    for (let i = 0; i < MAX_BOOK_PHOTOS + 2; i++) photos.push(await photoOn(anna, -2, i));
    await Promise.all(
      [owner, anna, ben].map((u) =>
        t.ok('heartPhoto', { photoId: photos[7], on: true }, u.session),
      ),
    );
    // The same heart twice is one.
    expect((await t.ok('heartPhoto', { photoId: photos[7], on: true }, ben.session)).hearts).toBe(
      3,
    );
    await t.ok('heartPhoto', { photoId: photos[0], on: true }, ben.session);
    expect((await t.ok('heartPhoto', { photoId: photos[0], on: false }, ben.session)).hearts).toBe(
      0,
    );
    const [, day, last] = (await book(ben)).days;
    expect(day!.photos).toHaveLength(MAX_BOOK_PHOTOS);
    expect(day!.photos.at(-1)).toEqual(expect.objectContaining({ id: photos[7], hearts: 3 }));
    expect(last!.photos).toEqual([]);
  });

  it('stay out when somebody in them says so, and organizers cannot put them back', async () => {
    const photoId = photos[7]!;
    await t.ok('keepPhotoOut', { photoId, out: true }, ben.session);
    const shown = async (user: TestUser) => (await book(user)).days[1]!.photos.map((p) => p.id);
    expect(await shown(owner)).not.toContain(photoId);
    // Organizers learn that somebody asked, not who; other members learn nothing.
    const day = dayAt(-2);
    expect((await book(owner)).photosOut).toEqual([{ photoId, day, by: 'member' }]);
    expect((await book(ben)).photosOut).toEqual([{ photoId, day, by: 'me' }]);
    expect((await book(anna)).photosOut).toEqual([]);
    await t.ok('leaveOutOfBook', { photoId, out: false }, owner.session);
    expect(await shown(owner)).not.toContain(photoId);
    const row = await new t.server.parse.Query('Photo').get(photoId, {
      sessionToken: owner.session,
    });
    expect(row.get('outOfBookFor')).toBeUndefined();
    await t.ok('keepPhotoOut', { photoId, out: false }, ben.session);
    expect(await shown(owner)).toContain(photoId);
  });

  it('leave out what organizers took out or hid', async () => {
    const [first, second] = photos as [string, string];
    for (const photoId of [first, second])
      await t.ok('heartPhoto', { photoId, on: true }, anna.session);
    expect((await t.call('leaveOutOfBook', { photoId: first, out: true }, anna.session)).code).toBe(
      FORBIDDEN,
    );
    await t.ok('leaveOutOfBook', { photoId: first, out: true }, owner.session);
    await t.ok('setPhotoHidden', { photoId: second, hidden: true }, owner.session);
    const { days, photosOut } = await book(owner);
    const shown = days[1]!.photos.map((p) => p.id);
    expect(shown).not.toContain(first);
    expect(shown).not.toContain(second);
    expect(photosOut).toEqual([{ photoId: first, day: dayAt(-2), by: 'organizers' }]);
    // A hidden photo is not there for others.
    expect((await t.call('heartPhoto', { photoId: second, on: true }, ben.session)).code).toBe(
      NOT_FOUND,
    );
  });
});

describe('photos that say nothing of when they were taken', () => {
  it('belong to the day of their step, however late they are added', async () => {
    const { activityId } = await t.ok(
      'saveActivity',
      {
        tripId,
        type: 'gathering',
        title: { default: 'Goodbye' },
        startAt: new Date(zonedDateToUtc(dayAt(-1), zone).getTime() + DAY / 2).toISOString(),
        config: {},
      },
      owner.session,
    );
    const add = async (more: object) => {
      const uploadId = await t.uploaded(anna.session, tripId, 'photo');
      return (await t.ok('addPhoto', { tripId, uploadId, ...more }, anna.session)).photoId;
    };
    const [ofStep, ofNothing] = [await add({ activityId }), await add({})];
    const { days } = await book(ben);
    expect(days[2]!.photos.map((p) => p.id)).toEqual([ofStep]);
    expect(days.flatMap((d) => d.photos.map((p) => p.id))).not.toContain(ofNothing);
    for (const photoId of [ofStep, ofNothing]) await t.ok('deletePhoto', { photoId }, anna.session);
  });
});

describe('afterwards', () => {
  it('takes no new line once the trip is archived, but still gives one back', async () => {
    expect((await line(anna, dayAt(-1), 'Goodbye')).status).toBe(200);
    await (await tripRow()).save({ status: 'archived' }, { useMasterKey: true });
    expectReason(await line(anna, dayAt(-1), 'Goodbye!'), 'TRIP_ARCHIVED');
    const last = (await mine(anna)).find((l) => l.day === dayAt(-1))!;
    await t.ok('deleteDayLine', { lineId: last.id }, anna.session);
    // One that is archived before its last evening is over, and opens its book.
    await move(-1, 1);
    expect((await book(ben)).open).toBe(true);
    await move(-3, -1);
    await (await tripRow()).save({ status: 'wrapped' }, { useMasterKey: true });
  });

  it('forgets a member who leaves: lines, hearts and wishes', async () => {
    const photoId = await photoOn(owner, -1);
    await t.ok('heartPhoto', { photoId, on: true }, ben.session);
    await t.ok('keepPhotoOut', { photoId, out: true }, ben.session);
    expect((await line(ben, dayAt(-1), 'Bye')).status).toBe(200);
    await t.ok('removeMember', { tripId, memberId: ids.ben }, owner.session);
    const { days, photosOut } = await book(owner);
    expect(days[2]!.lines).toEqual([]);
    expect(days[2]!.photos).toEqual([expect.objectContaining({ id: photoId, hearts: 0 })]);
    expect(photosOut.map((p) => p.photoId)).not.toContain(photoId);
  });

  it('keeps the lines from everyone but the functions', async () => {
    await expect(
      new t.server.parse.Query('DayLine').find({ sessionToken: owner.session }),
    ).rejects.toThrow();
  });
});
