import {
  isGuideRole,
  isWorn,
  rollCallIdInputSchema,
  rollCallInputSchema,
  rollCallTickInputSchema,
  startRollCallInputSchema,
  TAG_HASH_LENGTH,
  tagKinds,
  utcToZonedDate,
  type RollCallPerson,
  type RollCallState,
  type RollCallView,
} from '@trip-organizer/shared';
import {
  assertWritable,
  findAll,
  firstNameOf,
  hashToken,
  keyedLock,
  master,
  objectAccess,
  requireUser,
  stepAudience,
  travellingMembers,
  tripAccess,
  type ParseObject,
  type ParseUser,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import type { ParseSdk } from '../types';

/** A count somebody forgot to end does not take the ticks of the next one. */
const STALE_MS = 12 * 3_600_000;

interface Tick {
  here: boolean;
  at: string;
  by: string;
}

/**
 * Roll call (docs/plans/well-prepared.md, section 6): organizers and group
 * guides tick the group off, several at once, by hand or by scanning badges
 * and wristbands. A tick carries the time it was made, so one made without
 * signal finds its place when it arrives. Members do not see the counts; the
 * last one of each day is kept, and all go with the health snapshots.
 */
export function registerRollCall(Parse: ParseSdk) {
  const lock = keyedLock();

  const guideAccess = async (tripId: string, user: ParseUser) => {
    const access = await tripAccess(Parse, tripId, user);
    if (!isGuideRole(access.role))
      throw forbidden('Only organizers and guides can count the group.');
    return access;
  };
  const ownCall = async (rollCallId: string, user: ParseUser) => {
    const access = await objectAccess(Parse, 'RollCall', rollCallId, user);
    if (!isGuideRole(access.role))
      throw forbidden('Only organizers and guides can count the group.');
    return access;
  };

  /** Who should be there: those at the step, or everyone travelling. */
  const expectedNow = async (trip: ParseObject, activity: ParseObject | undefined) => {
    const step = activity
      ? await new Parse.Query('Activity').get(activity.id!, master).catch(() => null)
      : null;
    return step ? stepAudience(Parse, trip, step, 'attending') : travellingMembers(Parse, trip);
  };
  const end = async (call: ParseObject, trip: ParseObject, at: Date) => {
    const expected = await expectedNow(trip, call.get('activity') as ParseObject | undefined);
    call.set({ endedAt: at, expected: expected.map((m) => m.id!) });
    call.unset('openTrip');
    await call.save(null, master);
  };

  Parse.Cloud.define('startRollCall', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId, activityId } = parseInput(startRollCallInputSchema, request.params);
    const { trip, member } = await guideAccess(tripId, user);
    assertWritable(trip);
    const release = await lock(tripId);
    try {
      const now = new Date();
      const open = await new Parse.Query('RollCall').equalTo('openTrip', tripId).first(master);
      if (open) {
        // Two helpers who start at the same time count together.
        if (now.getTime() - open.createdAt!.getTime() < STALE_MS) return { rollCallId: open.id! };
        await end(open, trip, now);
      }
      const activity = activityId
        ? await new Parse.Query('Activity')
            .equalTo('trip', trip)
            .get(activityId, master)
            .catch(() => null)
        : null;
      if (activityId && !activity)
        throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Activity not found.');
      const day = utcToZonedDate(now, trip.get('timeZone') as string);
      const before = await findAll(
        new Parse.Query('RollCall').equalTo('trip', trip).equalTo('day', day),
      );
      const call = new Parse.Object('RollCall');
      const by = firstNameOf(member);
      call.set({
        trip,
        ...(activity ? { activity } : {}),
        day,
        startedByName: by,
        openTrip: tripId,
        // Whoever counts is there.
        ticks: { [member.id!]: { here: true, at: now.toISOString(), by } satisfies Tick },
      });
      await call.save(null, master).catch((err: { code?: number }) => {
        throw err.code === Parse.Error.DUPLICATE_VALUE
          ? new Parse.Error(Parse.Error.CONNECTION_FAILED, 'Somebody else just started. Try again.')
          : err;
      });
      if (before.length) await Parse.Object.destroyAll(before, master);
      return { rollCallId: call.id! };
    } finally {
      release();
    }
  });

  Parse.Cloud.define('rollCallTick', async (request) => {
    const user = requireUser(Parse, request.user);
    const { rollCallId, memberId, here, at } = parseInput(rollCallTickInputSchema, request.params);
    const { member } = await ownCall(rollCallId, user);
    const release = await lock(rollCallId);
    try {
      const call = await new Parse.Query('RollCall').get(rollCallId, master);
      const made = new Date(Math.min(Date.parse(at), Date.now()));
      const endedAt = call.get('endedAt') as Date | undefined;
      // Made before the end, without signal: it still belongs to this count.
      if (endedAt && made > endedAt) throw invalid('ROLL_CALL_ENDED');
      const trip = call.get('trip') as ParseObject;
      const person = await new Parse.Query('TripMember')
        .equalTo('trip', trip)
        .get(memberId, master)
        .catch(() => null);
      if (!person) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Member not found.');
      const last = ((call.get('ticks') ?? {}) as Record<string, Tick>)[memberId];
      if (last && Date.parse(last.at) > made.getTime()) return { here: last.here };
      const tick: Tick = { here, at: made.toISOString(), by: firstNameOf(member) };
      // One member's key: two helpers' ticks never write over each other.
      call.set(`ticks.${memberId}`, tick);
      await call.save(null, master);
      return { here };
    } finally {
      release();
    }
  });

  Parse.Cloud.define('endRollCall', async (request) => {
    const user = requireUser(Parse, request.user);
    const { rollCallId } = parseInput(rollCallIdInputSchema, request.params);
    const { object: call, trip } = await ownCall(rollCallId, user);
    if (!call.get('endedAt')) await end(call, trip, new Date());
    return { ended: true };
  });

  Parse.Cloud.define('rollCall', async (request): Promise<RollCallView> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(rollCallInputSchema, request.params);
    const { trip } = await guideAccess(tripId, user);
    const [calls, members, tags] = await Promise.all([
      findAll(new Parse.Query('RollCall').equalTo('trip', trip)),
      findAll(new Parse.Query('TripMember').equalTo('trip', trip)),
      findAll(
        new Parse.Query('TripTag')
          .equalTo('trip', trip)
          .containedIn('kind', tagKinds.filter(isWorn)),
      ),
    ]);
    const nameOf = new Map(
      members.map((m) => [m.id!, (m.get('displayName') as string | undefined) || firstNameOf(m)]),
    );
    const state = async (call: ParseObject): Promise<RollCallState> => {
      const endedAt = call.get('endedAt') as Date | undefined;
      const activity = call.get('activity') as ParseObject | undefined;
      const ticks = (call.get('ticks') ?? {}) as Record<string, Tick>;
      const ids = endedAt
        ? ((call.get('expected') ?? []) as string[])
        : (await expectedNow(trip, activity)).map((m) => m.id!);
      const expected = new Set(ids);
      const people = (list: Iterable<string>): RollCallPerson[] =>
        [...list]
          .filter((id) => nameOf.has(id))
          .map((memberId) => {
            const tick = ticks[memberId]?.here ? ticks[memberId] : null;
            return {
              memberId,
              name: nameOf.get(memberId)!,
              at: tick?.at ?? null,
              by: tick?.by ?? null,
            };
          });
      const travelling = members.filter((m) => m.get('rsvp') !== 'no').map((m) => m.id!);
      return {
        id: call.id!,
        activityId: activity?.id ?? null,
        startedAt: call.createdAt!.toISOString(),
        startedBy: (call.get('startedByName') as string | undefined) ?? '',
        endedAt: endedAt?.toISOString() ?? null,
        expected: people(expected),
        // Of a finished count only those who were there after all.
        notExpected: people(
          travelling.filter((id) => !expected.has(id) && (!endedAt || ticks[id]?.here)),
        ),
      };
    };
    const open = calls.find((c) => c.get('openTrip'));
    const past = calls
      .filter((c) => c.get('endedAt'))
      .sort((a, b) => b.createdAt!.getTime() - a.createdAt!.getTime());
    return {
      current: open ? await state(open) : null,
      past: await Promise.all(past.map(state)),
      codes: Object.fromEntries(
        tags.map((tag) => [
          hashToken(tag.get('token') as string).slice(0, TAG_HASH_LENGTH),
          (tag.get('tripMember') as ParseObject).id!,
        ]),
      ),
    };
  });
}

/** A member who left: their ticks go, in every count of the trip. */
export async function forgetInRollCalls(Parse: ParseSdk, trip: ParseObject, memberId: string) {
  const calls = await findAll(new Parse.Query('RollCall').equalTo('trip', trip));
  for (const call of calls) {
    const { [memberId]: _gone, ...ticks } = (call.get('ticks') ?? {}) as Record<string, Tick>;
    call.set('ticks', ticks);
    if (call.get('expected'))
      call.set(
        'expected',
        (call.get('expected') as string[]).filter((id) => id !== memberId),
      );
  }
  if (calls.length) await Parse.Object.saveAll(calls, master);
}
