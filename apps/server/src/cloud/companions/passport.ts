import {
  countryOfTimeZone,
  defaultTripSettings,
  isStepArt,
  moduleArtKindOf,
  stampMoment,
  stampOpen,
  stampPassportInputSchema,
  type TripSettings,
} from '@trip-organizer/shared';
import {
  assertWritable,
  master,
  requireUser,
  tripAccess,
  userOnlyAcl,
  type ParseObject,
} from '../context';
import { invalid, parseInput } from '../errors';
import { activityOfTrip } from '../media/photos';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * The trip passport (docs/plans/day-companions.md, section 8): a step is
 * pressed into the member's passport by *I was here* or *I'm here* during it
 * (30 minutes before to 2 hours after), or by a to-do of the step they
 * completed, once it has begun. The stamp belongs to the user alone and keeps
 * what the step was, so the lifetime passport survives changes to the plan.
 */
export function registerPassport(Parse: ParseSdk, _deps: CloudDeps) {
  Parse.Cloud.define('stampPassport', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(stampPassportInputSchema, request.params);
    const access = await tripAccess(Parse, input.tripId, user);
    assertWritable(access.trip);
    const settings = {
      ...defaultTripSettings,
      ...(access.trip.get('settings') ?? {}),
    } as TripSettings;
    if (!settings.passport) throw invalid('PASSPORT_OFF');
    const step = (await activityOfTrip(Parse, input.tripId, input.activityId))!;
    if (step.get('status') === 'cancelled') throw invalid('CANCELLED');
    const now = new Date();
    const timing = {
      startAt: step.get('startAt') as Date,
      endAt: (step.get('endAt') as Date | undefined) ?? null,
      allDay: Boolean(step.get('allDay')),
    };
    if (input.source === 'todo') {
      const begun = now.getTime() >= timing.startAt.getTime() - 30 * 60_000;
      const actions = await new Parse.Query('Action')
        .equalTo('activity', step)
        .limit(100)
        .find(master);
      const done = actions.length
        ? await new Parse.Query('ActionResponse')
            .containedIn('action', actions)
            .equalTo('subject', access.member)
            .equalTo('status', 'done')
            .first(master)
        : undefined;
      if (!begun || !done) throw invalid('STAMP_NOT_NOW');
    } else if (!stampOpen(timing, stampMoment(input.at, now))) {
      // Asked for without signal, sent later: the moment of the tap counts.
      throw invalid('STAMP_NOT_NOW');
    }

    const existing = await new Parse.Query('PassportStamp')
      .equalTo('user', user)
      .equalTo('activity', step)
      .first(master);
    if (existing) return { stampId: existing.id, at: (existing.get('at') as Date).toISOString() };

    const first = await new Parse.Query('Activity')
      .equalTo('trip', access.trip)
      .notEqualTo('status', 'cancelled')
      .ascending('startAt')
      .first(master);
    const stored = step.get('art');
    const art = isStepArt(stored) ? stored : moduleArtKindOf(step.get('type'), step.get('config'));
    const stamp = new Parse.Object('PassportStamp');
    stamp.set({
      user,
      trip: access.trip,
      activity: step,
      art,
      title: step.get('title'),
      tripTitle: access.trip.get('title'),
      source: input.source,
      // Earned by a to-do: the step's own moment (it has begun), not the day the passport was opened.
      at:
        input.source === 'todo'
          ? timing.startAt < now
            ? timing.startAt
            : now
          : stampMoment(input.at, now),
    });
    const place = (step.get('location') as { name?: string } | undefined)?.name;
    if (place) stamp.set('place', place);
    const country = countryOfTimeZone(access.trip.get('timeZone') as string);
    if (country) stamp.set('country', country);
    const destination = (access.trip.get('destination') as { name?: string } | undefined)?.name;
    if (destination) stamp.set('destination', destination);
    const rare = art === 'aurora' ? 'aurora' : first?.id === step.id ? 'first' : null;
    if (rare) stamp.set('rare', rare);
    stamp.setACL(userOnlyAcl(Parse, user));
    await stamp.save(null, master);
    return { stampId: stamp.id, at: (stamp.get('at') as Date).toISOString() };
  });
}

export type { ParseObject };
