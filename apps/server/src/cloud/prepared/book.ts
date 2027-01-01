import {
  bookDays,
  bookOpensAt,
  dayLineIdInputSchema,
  heartPhotoInputSchema,
  keepPhotoOutInputSchema,
  leaveOutOfBookInputSchema,
  myDayLinesInputSchema,
  pickForBook,
  questionOf,
  saveDayLineInputSchema,
  tripBookInputSchema,
  utcToZonedDate,
  type BookLine,
  type BookPhoto,
  type BookQuestion,
  type DayLine,
  type FileInfo,
  type PhotoOut,
  type TripBook,
} from '@trip-organizer/shared';
import {
  assertWritable,
  findAll,
  firstNameOf,
  keyedLock,
  master,
  objectAccess,
  requireUser,
  tripAccess,
  type ParseObject,
  type ParseUser,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import type { ParseSdk } from '../types';

const tripTimes = (trip: ParseObject) => ({
  startDate: trip.get('startDate') as Date,
  endDate: trip.get('endDate') as Date,
  timeZone: trip.get('timeZone') as string,
});
const writerOf = (line: ParseObject) => (line.get('tripMember') as ParseObject).id!;
const listOf = (photo: ParseObject, field: 'hearts' | 'outOfBookFor') =>
  (photo.get(field) as string[] | undefined) ?? [];

/**
 * The trip book (docs/plans/well-prepared.md, section 7): a line a day from
 * each member, hearts that choose the photos, and the pages they make, from
 * the last evening on. Lines are the server's alone until then. An unsigned
 * one stays unsigned for organizers too, and a photo a member wants out of the
 * book is out, whatever the organizers choose.
 */
export function registerBook(Parse: ParseSdk) {
  const lock = keyedLock();

  Parse.Cloud.define('myDayLines', async (request): Promise<{ lines: DayLine[] }> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(myDayLinesInputSchema, request.params);
    const { member } = await tripAccess(Parse, tripId, user);
    const lines = await findAll(new Parse.Query('DayLine').equalTo('tripMember', member));
    return {
      lines: lines.map((l) => ({
        id: l.id!,
        day: l.get('day') as string,
        question: l.get('question') as BookQuestion,
        text: l.get('text') as string,
        named: l.get('named') === true,
      })),
    };
  });

  Parse.Cloud.define('saveDayLine', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveDayLineInputSchema, request.params);
    const { trip, member } = await tripAccess(Parse, input.tripId, user);
    assertWritable(trip);
    const times = tripTimes(trip);
    const index = bookDays(times).indexOf(input.day);
    if (index < 0 || input.day > utcToZonedDate(new Date(), times.timeZone))
      throw invalid('day: Not a day of the trip so far');
    const release = await lock(`${member.id}:${input.day}`);
    try {
      const line =
        (await new Parse.Query('DayLine')
          .equalTo('tripMember', member)
          .equalTo('day', input.day)
          .first(master)) ?? new Parse.Object('DayLine');
      line.set({
        trip,
        tripMember: member,
        day: input.day,
        question: questionOf(index),
        text: input.text,
        named: input.named,
      });
      line.setACL(new Parse.ACL());
      await line.save(null, master);
      return { lineId: line.id! };
    } finally {
      release();
    }
  });

  /** Its writer takes a line back whenever they like, from an archived trip too. */
  Parse.Cloud.define('deleteDayLine', async (request) => {
    const user = requireUser(Parse, request.user);
    const { lineId } = parseInput(dayLineIdInputSchema, request.params);
    const { object: line, member } = await objectAccess(Parse, 'DayLine', lineId, user);
    // Nobody else learns that there is a line, or whose.
    if (writerOf(line) !== member.id)
      throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Object not found.');
    await line.destroy(master);
    return { deleted: true };
  });

  /** A photo the member can see: a hidden one is only for organizers and its uploader. */
  const photoAccess = async (photoId: string, user: ParseUser) => {
    const access = await objectAccess(Parse, 'Photo', photoId, user);
    const uploader = (access.object.get('uploader') as ParseObject).id;
    if (access.object.get('hidden') && !access.isOrganizer && uploader !== access.member.id)
      throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Object not found.');
    return access;
  };

  Parse.Cloud.define('heartPhoto', async (request) => {
    const user = requireUser(Parse, request.user);
    const { photoId, on } = parseInput(heartPhotoInputSchema, request.params);
    const { object: photo, member } = await photoAccess(photoId, user);
    // One at a time in the database: two hearts in the same moment both count.
    if (on) photo.addUnique('hearts', member.id!);
    else photo.remove('hearts', member.id!);
    await photo.save(null, master);
    return { hearts: listOf(photo, 'hearts').length };
  });

  Parse.Cloud.define('keepPhotoOut', async (request) => {
    const user = requireUser(Parse, request.user);
    const { photoId, out } = parseInput(keepPhotoOutInputSchema, request.params);
    const { object: photo, member } = await photoAccess(photoId, user);
    if (out) photo.addUnique('outOfBookFor', member.id!);
    else photo.remove('outOfBookFor', member.id!);
    await photo.save(null, master);
    return { out };
  });

  Parse.Cloud.define('leaveOutOfBook', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(leaveOutOfBookInputSchema, request.params);
    const { object, isOrganizer } =
      'photoId' in input
        ? await objectAccess(Parse, 'Photo', input.photoId, user)
        : await objectAccess(Parse, 'DayLine', input.lineId, user);
    if (!isOrganizer) throw forbidden('Only organizers choose what is in the book.');
    object.set('photoId' in input ? 'outOfBook' : 'out', input.out);
    await object.save(null, master);
    return { out: input.out };
  });

  Parse.Cloud.define('tripBook', async (request): Promise<TripBook> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(tripBookInputSchema, request.params);
    const { trip, member, isOrganizer } = await tripAccess(Parse, tripId, user);
    const times = tripTimes(trip);
    const opensAt = bookOpensAt(times);
    // An archived trip is over, and takes no more lines: also one that ended early.
    const open = trip.get('status') === 'archived' || new Date() >= opensAt;
    const [allLines, photos] = await Promise.all([
      findAll(
        open
          ? new Parse.Query('DayLine').equalTo('trip', trip)
          : new Parse.Query('DayLine').equalTo('tripMember', member),
      ),
      findAll(
        new Parse.Query('Photo')
          .equalTo('trip', trip)
          .notEqualTo('hidden', true)
          .notEqualTo('mediaType', 'video')
          .include('activity'),
      ),
    ]);
    const named = [...new Set(allLines.filter((l) => l.get('named')).map(writerOf))];
    const names = new Map(
      named.length
        ? (await findAll(new Parse.Query('TripMember').containedIn('objectId', named))).map((m) => [
            m.id!,
            firstNameOf(m),
          ])
        : [],
    );
    const days = bookDays(times);
    const dayAt = (at: Date) => utcToZonedDate(at, times.timeZone);
    /** A photo that says nothing of when it was taken has the time it was added: its step knows better. */
    const takenAt = (photo: ParseObject) => {
      const at = (photo.get('takenAt') as Date | undefined) ?? photo.createdAt!;
      if (days.includes(dayAt(at))) return at;
      const step = photo.get('activity') as ParseObject | undefined;
      return (step?.get('startAt') as Date | undefined) ?? at;
    };
    const dayOf = (photo: ParseObject) => dayAt(takenAt(photo));

    const photosOut: PhotoOut[] = [];
    const inBook = photos.filter((photo) => {
      const asked = listOf(photo, 'outOfBookFor');
      const by = asked.includes(member.id!)
        ? ('me' as const)
        : asked.length
          ? ('member' as const)
          : photo.get('outOfBook')
            ? ('organizers' as const)
            : null;
      if (!by) return true;
      if (by === 'me' || isOrganizer) photosOut.push({ photoId: photo.id!, day: dayOf(photo), by });
      return false;
    });

    const lineOf = (line: ParseObject): BookLine => ({
      id: line.id!,
      question: line.get('question') as BookQuestion,
      text: line.get('text') as string,
      name: line.get('named') ? (names.get(writerOf(line)) ?? null) : null,
      mine: writerOf(line) === member.id,
      out: line.get('out') === true,
    });
    const photoOf = (photo: ParseObject): BookPhoto => {
      const info = photo.get('fileInfo') as FileInfo | undefined;
      return {
        id: photo.id!,
        hearts: listOf(photo, 'hearts').length,
        caption: (photo.get('caption') as string | undefined) ?? null,
        width: info?.width ?? null,
        height: info?.height ?? null,
      };
    };
    return {
      opensAt: opensAt.toISOString(),
      open,
      days: days.map((date, i) => ({
        date,
        question: questionOf(i),
        lines: allLines
          .filter((l) => l.get('day') === date)
          .sort((a, b) => a.createdAt!.getTime() - b.createdAt!.getTime())
          .map(lineOf)
          .filter((l) => !l.out || l.mine || isOrganizer),
        photos: open
          ? pickForBook(
              inBook
                .filter((p) => dayOf(p) === date)
                .map((p) => ({
                  id: p.id!,
                  takenAt: takenAt(p).toISOString(),
                  hearts: listOf(p, 'hearts').length,
                  photo: p,
                })),
            ).map((p) => photoOf(p.photo))
          : [],
      })),
      photosOut,
    };
  });
}

/** A member who leaves takes their hearts along, and what they asked to keep out no longer is. */
export async function forgetInBook(Parse: ParseSdk, trip: ParseObject, memberId: string) {
  for (const field of ['hearts', 'outOfBookFor'] as const) {
    const photos = await findAll(
      new Parse.Query('Photo').equalTo('trip', trip).equalTo(field, memberId),
    );
    for (const photo of photos) photo.remove(field, memberId);
    if (photos.length) await Parse.Object.saveAll(photos, master);
  }
}
