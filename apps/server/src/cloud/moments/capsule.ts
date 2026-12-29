import type { Db } from 'mongodb';
import {
  capsuleNoteIdInputSchema,
  capsulePhase,
  capsuleTimes,
  capsuleTripInputSchema,
  isAnniversary,
  pickText,
  saveCapsuleNoteInputSchema,
  type CapsuleAudience,
  type CapsuleTimes,
  type CapsuleView,
  type TranslatableText,
} from '@trip-organizer/shared';
import {
  findAll,
  firstNameOf,
  master,
  objectAccess,
  requireUser,
  travellingMembers,
  tripAccess,
  type ParseObject,
  type ParseUser,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { notify } from '../notify';
import type { CloudDeps, ParseSdk } from '../types';

const DAY = 24 * 3_600_000;
/** The anniversary is told in the morning, not at midnight. */
const MORNING = 9 * 3_600_000;

const timesOf = (trip: ParseObject): CapsuleTimes =>
  capsuleTimes({
    startDate: trip.get('startDate') as Date,
    endDate: trip.get('endDate') as Date,
    timeZone: trip.get('timeZone') as string,
  });

const authorOf = (note: ParseObject) => (note.get('tripMember') as ParseObject).id!;

/**
 * The trip's time capsule (docs/plans/shared-moments.md, section 7): notes
 * written from the first evening until a week after the trip, and read a year
 * after its last day. Until then nobody can read them, organizers and authors
 * included: the rows are the server's alone, and this is the only way to them.
 */
export function registerCapsule(Parse: ParseSdk) {
  const notesOf = (trip: ParseObject) =>
    findAll(new Parse.Query('CapsuleNote').equalTo('trip', trip));

  Parse.Cloud.define('capsule', async (request): Promise<CapsuleView> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(capsuleTripInputSchema, request.params);
    const { trip, member } = await tripAccess(Parse, tripId, user);
    const times = timesOf(trip);
    const now = new Date();
    const phase = capsulePhase(times, now);
    const notes = await notesOf(trip);
    const mine = notes.filter((n) => authorOf(n) === member.id);
    const changeable = phase === 'writing' && now < times.sealedAt;
    const group = phase === 'open' ? notes.filter((n) => n.get('audience') === 'group') : [];
    const authors = new Map(
      group.length
        ? (
            await new Parse.Query('TripMember')
              .containedIn('objectId', [...new Set(group.map(authorOf))])
              .limit(1000)
              .find(master)
          ).map((m) => [m.id!, firstNameOf(m)])
        : [],
    );
    return {
      phase,
      from: times.from.toISOString(),
      sealedAt: times.sealedAt.toISOString(),
      until: times.until.toISOString(),
      opensAt: times.opensAt.toISOString(),
      mine: mine.map((n) => ({
        id: n.id!,
        audience: n.get('audience') as CapsuleAudience,
        text: changeable || phase === 'open' ? (n.get('text') as string) : null,
        open: changeable,
      })),
      group: group.map((n) => ({
        id: n.id!,
        memberId: authorOf(n),
        name: authors.get(authorOf(n)) ?? '',
        text: n.get('text') as string,
      })),
    };
  });

  Parse.Cloud.define('saveCapsuleNote', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveCapsuleNoteInputSchema, request.params);
    const { trip, member } = await tripAccess(Parse, input.tripId, user);
    const times = timesOf(trip);
    const now = new Date();
    if (capsulePhase(times, now) !== 'writing') throw invalid('CAPSULE_CLOSED');
    const existing = await new Parse.Query('CapsuleNote')
      .equalTo('tripMember', member)
      .equalTo('audience', input.audience)
      .first(master);
    // After the trip a new note may still go in, but what is in stays as it was.
    if (existing && now >= times.sealedAt) throw invalid('CAPSULE_CLOSED');
    const note = existing ?? new Parse.Object('CapsuleNote');
    note.set({ trip, tripMember: member, audience: input.audience, text: input.text });
    note.setACL(new Parse.ACL());
    await note.save(null, master);
    return { noteId: note.id! };
  });

  /** Its author takes a note back whenever they like; organizers can remove one once it is read. */
  Parse.Cloud.define('deleteCapsuleNote', async (request) => {
    const user = requireUser(Parse, request.user);
    const { noteId } = parseInput(capsuleNoteIdInputSchema, request.params);
    const {
      object: note,
      trip,
      member,
      isOrganizer,
    } = await objectAccess(Parse, 'CapsuleNote', noteId, user);
    const readable =
      isOrganizer &&
      note.get('audience') === 'group' &&
      capsulePhase(timesOf(trip), new Date()) === 'open';
    if (authorOf(note) !== member.id && !readable)
      throw forbidden('Only the person who wrote a note can take it back.');
    await note.destroy(master);
    return { deleted: true };
  });
}

/**
 * The first anniversary (docs/plans/shared-moments.md, D10): a line in the
 * bell and one email, on the morning a year after the trip's last day. The
 * trip is marked before anything is sent, so two workers never both do it. A
 * trip whose anniversary passed long ago (the app was not here yet, or the
 * worker was off) is marked in silence.
 */
export async function rememberTrips(
  { Parse, deps, db }: { Parse: ParseSdk; deps: CloudDeps; db: Db },
  now = new Date(),
) {
  const trips = await new Parse.Query('Trip')
    .doesNotExist('rememberedAt')
    .lessThanOrEqualTo('endDate', new Date(now.getTime() - 364 * DAY))
    .containedIn('status', ['wrapped', 'archived'])
    .ascending('endDate')
    .limit(200)
    .find(master);
  let remembered = 0;
  for (const trip of trips) {
    const times = timesOf(trip);
    if (now.getTime() < times.opensAt.getTime() + MORNING) continue;
    const claimed = await db
      .collection<{ _id: string }>('Trip')
      .updateOne(
        { _id: trip.id!, rememberedAt: { $exists: false } },
        { $set: { rememberedAt: now } },
      );
    if (!claimed.modifiedCount || !isAnniversary(times, now)) continue;
    const [members, notes] = await Promise.all([
      travellingMembers(Parse, trip),
      new Parse.Query('CapsuleNote').equalTo('trip', trip).count(master),
    ]);
    const title = trip.get('title') as TranslatableText;
    await notify(Parse, deps, {
      users: members.map((m) => m.get('user') as ParseUser | undefined),
      trip,
      kind: 'anniversary',
      payload: { trip: title, tripId: trip.id, notes: notes ? 'yes' : 'no' },
      email: {
        kind: notes ? 'anniversaryCapsule' : 'anniversary',
        path: `/trips/${trip.id}/capsule`,
        params: (locale) => ({ trip: pickText(title, locale) }),
      },
    });
    remembered += 1;
  }
  return { remembered };
}
