import {
  answerMoodInputSchema,
  MOOD_MIN_ANSWERS,
  MOOD_OPEN_HOURS,
  moods,
  moodTripInputSchema,
  utcToZonedDate,
  type Mood,
} from '@trip-organizer/shared';
import {
  assertWritable,
  findAll,
  firstNameOf,
  master,
  objectAccess,
  organizerAccess,
  organizerUsers,
  requireUser,
  travellingMembers,
  tripAcl,
  userOnlyAcl,
  type ParseObject,
  type ParseUser,
} from '../context';
import { invalid, parseInput } from '../errors';
import { notify } from '../notify';
import type { CloudDeps, ParseSdk } from '../types';

const HOUR = 3_600_000;

/**
 * *How are you holding up?* (docs/plans/quiet-helpers.md, section 2). An
 * organizer asks, once a day; members answer with one of three faces and may
 * ask to talk. Organizers see counts once three have answered, and who wants
 * to talk, never whose face was which: the answer itself is readable by its
 * member alone. Never on a phone: a card on My Trip and the bell.
 */
export function registerMood(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('askMood', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(moodTripInputSchema, request.params);
    const { trip, member } = await organizerAccess(Parse, tripId, user);
    assertWritable(trip);
    const now = new Date();
    const closesAt = new Date(now.getTime() + MOOD_OPEN_HOURS * HOUR);
    const ask = new Parse.Object('MoodAsk');
    ask.set({
      trip,
      askedBy: member,
      askedByName: firstNameOf(member),
      key: `${trip.id}:${utcToZonedDate(now, trip.get('timeZone') as string)}`,
      closesAt,
      purgeAt: new Date(closesAt.getTime() + 48 * HOUR),
    });
    ask.setACL(tripAcl(Parse, trip.id!));
    // The unique index decides, also between two organizers asking at once.
    await ask.save(null, master).catch((err: { code?: number }) => {
      if (err.code === Parse.Error.DUPLICATE_VALUE) throw invalid('MOOD_ASKED');
      throw err;
    });
    const members = await travellingMembers(Parse, trip);
    await notify(Parse, deps, {
      users: members.filter((m) => m.id !== member.id).map((m) => m.get('user') as ParseUser),
      trip,
      kind: 'mood_check',
      payload: { name: firstNameOf(member) },
    });
    return { askId: ask.id };
  });

  Parse.Cloud.define('answerMood', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(answerMoodInputSchema, request.params);
    const { object: ask, trip, member } = await objectAccess(Parse, 'MoodAsk', input.askId, user);
    assertWritable(trip);
    if ((ask.get('closesAt') as Date) <= new Date()) throw invalid('MOOD_CLOSED');
    const mine = () =>
      new Parse.Query('MoodAnswer').equalTo('ask', ask).equalTo('tripMember', member).first(master);
    const existing = await mine();
    const wantedToTalk = Boolean(existing?.get('talk'));
    const save = async (row: ParseObject) => {
      row.set({
        trip,
        ask,
        tripMember: member,
        mood: input.mood,
        talk: input.talk,
        at: new Date(),
        purgeAt: ask.get('purgeAt') as Date,
      });
      row.setACL(userOnlyAcl(Parse, user));
      await row.save(null, master);
    };
    // Two taps at once: the second meets the first one's row.
    await save(existing ?? new Parse.Object('MoodAnswer')).catch(async (err: { code?: number }) => {
      const row = err.code === Parse.Error.DUPLICATE_VALUE ? await mine() : undefined;
      if (!row) throw err;
      await save(row);
    });
    if (input.talk && !wantedToTalk)
      await notify(Parse, deps, {
        users: (await organizerUsers(Parse, trip)).filter((u) => u.id !== user.id),
        trip,
        kind: 'wants_talk',
        payload: { name: firstNameOf(member), memberId: member.id },
      });
    return { mood: input.mood, talk: input.talk };
  });

  /** The latest question and what came back, for organizers. */
  Parse.Cloud.define('moodReport', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(moodTripInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const ask = await new Parse.Query('MoodAsk')
      .equalTo('trip', trip)
      .descending('createdAt')
      .first(master);
    if (!ask) return null;
    const answers = await findAll(
      new Parse.Query('MoodAnswer').equalTo('ask', ask).include('tripMember'),
    );
    const counts = Object.fromEntries(
      moods.map((m) => [m, answers.filter((a) => a.get('mood') === m).length]),
    ) as Record<Mood, number>;
    const closesAt = ask.get('closesAt') as Date;
    return {
      askedAt: ask.createdAt!.toISOString(),
      closesAt: closesAt.toISOString(),
      open: closesAt > new Date(),
      /** Asked today, in the trip's time zone: tomorrow it can be asked again. */
      today:
        ask.get('key') ===
        `${trip.id}:${utcToZonedDate(new Date(), trip.get('timeZone') as string)}`,
      answered: answers.length,
      counts: answers.length >= MOOD_MIN_ANSWERS ? counts : null,
      talk: answers
        .filter((a) => a.get('talk') && a.get('tripMember'))
        .map((a) => {
          const who = a.get('tripMember') as ParseObject;
          return {
            memberId: who.id!,
            name: (who.get('displayName') as string) || firstNameOf(who),
          };
        })
        // By name, not in the order they answered.
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  });
}
