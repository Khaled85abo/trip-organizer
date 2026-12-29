import {
  deleteActivityInputSchema,
  getModule,
  mealConfigSchema,
  mealChoiceSchema,
  moduleActionsFor,
  pickText,
  saveActivityInputSchema,
  ticketedConfigSchema,
  transportConfigSchema,
  travelChoiceSchema,
  utcToZonedDate,
  validateMealChoice,
  validateTravelChoice,
  type ModuleType,
  type Participation,
  type TranslatableText,
} from '@trip-organizer/shared';
import { diffSnapshots, factsOf, recordChange, snapshotOf } from '../changes';
import {
  assertWritable,
  findAll,
  master,
  organizerAccess,
  type ParseObject,
  type ParseUser,
  requireUser,
  stepAudience,
  tripAcl,
} from '../context';
import { invalid, parseInput } from '../errors';
import { removePlaceStory } from '../moments/placeStories';
import { notify } from '../notify';
import { cancelReminders, scheduleActionReminder } from '../reminders';
import type { CloudDeps, ParseSdk } from '../types';
import { keepChangeAsk } from './changeAsk';

/** Sets a field, or removes it when the new value is empty. */
export function assign(object: ParseObject, key: string, value: unknown) {
  if (value === undefined || value === null) object.unset(key);
  else object.set(key, value);
}

/** Deletes an action with its responses and pending reminders. */
export async function deleteActionCascade(Parse: ParseSdk, action: ParseObject) {
  const responses = await new Parse.Query('ActionResponse')
    .equalTo('action', action)
    .limit(10_000)
    .find(master);
  await Parse.Object.destroyAll(responses, master);
  await cancelReminders(Parse, 'action', action);
  await action.destroy(master);
}

/**
 * Keeps an activity's module actions in step with its config: a meal with a
 * dish choice gets a `choose` action, an opt-in activity an `rsvp`, a
 * briefing an `acknowledge` (docs/03-activity-modules.md#actions-what-a-point-asks-of-you).
 */
export async function syncModuleActions(Parse: ParseSdk, activity: ParseObject, now = new Date()) {
  const trip = activity.get('trip') as ParseObject;
  const specs = moduleActionsFor({
    type: activity.get('type') as ModuleType,
    config: activity.get('config'),
    participation: activity.get('participation') as Participation,
  });
  const existing = await new Parse.Query('Action')
    .equalTo('activity', activity)
    .equalTo('source', 'module')
    .find(master);
  const byKey = new Map(existing.map((a) => [a.get('moduleKey') as string, a]));
  const deadline = activity.get('choiceDeadline') as Date | undefined;

  for (const spec of specs) {
    const action = byKey.get(spec.moduleKey) ?? new Parse.Object('Action');
    byKey.delete(spec.moduleKey);
    action.set({
      trip,
      activity,
      kind: spec.kind,
      required: spec.required,
      audience: { type: spec.audience },
      fallback: spec.fallback,
      source: 'module',
      moduleKey: spec.moduleKey,
      completableBy: ['member', 'organizer'],
      config: spec.choiceKind ? { choiceKind: spec.choiceKind } : {},
    });
    assign(action, 'deadline', deadline);
    // A deadline moved into the future reopens the action.
    if (!deadline || deadline > now) action.unset('closedAt');
    action.setACL(tripAcl(Parse, trip.id!));
    await action.save(null, master);
    await scheduleActionReminder(Parse, action, now);
  }
  for (const stale of byKey.values()) await deleteActionCascade(Parse, stale);
}

/**
 * After a menu or slot change, choices that point at dishes or slots that no
 * longer exist are removed, and their members are asked to choose again. The
 * kitchen never counts a dish that is not on the menu.
 */
export async function invalidateStaleChoices(
  Parse: ParseSdk,
  deps: CloudDeps,
  activity: ParseObject,
) {
  const type = activity.get('type') as ModuleType;
  if (type !== 'meal' && type !== 'ticketed' && type !== 'transport') return;
  const choices = await new Parse.Query('Choice')
    .equalTo('activity', activity)
    .include('tripMember')
    .limit(10_000)
    .find(master);
  const stale = choices.filter((choice) => {
    if (type === 'meal') {
      const config = mealConfigSchema.parse(activity.get('config'));
      const value = mealChoiceSchema.safeParse(choice.get('value'));
      return !value.success || validateMealChoice(config, value.data) !== null;
    }
    if (type === 'transport') {
      // A way the organizer no longer offers. Passengers of a driver who has
      // to choose again lose their seat too: they are asked as well.
      const config = transportConfigSchema.parse(activity.get('config'));
      const value = travelChoiceSchema.safeParse(choice.get('value'));
      return !value.success || validateTravelChoice(config, value.data) !== null;
    }
    const config = ticketedConfigSchema.parse(activity.get('config'));
    const slotId = (choice.get('value') as { slotId?: string }).slotId;
    return !config.slots.some((s) => s.id === slotId);
  });
  if (type === 'transport') {
    const goneDrivers = new Set(
      stale
        .filter((c) => (c.get('value') as { drive?: unknown }).drive)
        .map((c) => (c.get('tripMember') as ParseObject).id),
    );
    for (const choice of choices) {
      const rideWith = (choice.get('value') as { rideWith?: string }).rideWith;
      if (rideWith && goneDrivers.has(rideWith) && !stale.includes(choice)) stale.push(choice);
    }
  }
  if (!stale.length) return;

  const actions = await new Parse.Query('Action')
    .equalTo('activity', activity)
    .equalTo('kind', 'choose')
    .find(master);
  const responses = actions.length
    ? await new Parse.Query('ActionResponse')
        .containedIn('action', actions)
        .containedIn(
          'subject',
          stale.map((c) => c.get('tripMember')),
        )
        .find(master)
    : [];
  await Parse.Object.destroyAll([...responses, ...stale], master);

  const trip = activity.get('trip') as ParseObject;
  const tripRow = await trip.fetch(master);
  const tripTitle = tripRow.get('title') as TranslatableText;
  const title = activity.get('title') as TranslatableText;
  await notify(Parse, deps, {
    users: stale.map((c) => (c.get('tripMember') as ParseObject).get('user') as ParseUser),
    trip: tripRow,
    kind: 'choose_again',
    payload: { activity: title, trip: tripTitle, tripId: trip.id, activityId: activity.id },
    email: {
      kind: type === 'transport' ? 'travelChanged' : 'chooseAgain',
      path: `/trips/${trip.id}?focus=${activity.id}`,
      params: (locale) => ({
        trip: pickText(tripTitle, locale),
        activity: pickText(title, locale),
      }),
    },
  });
}

/** The most an activity may weigh, as JSON (S46). The parse limit for a request is 512 KB. */
const MAX_ACTIVITY_BYTES = 256 * 1024;

export function registerActivities(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('saveActivity', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveActivityInputSchema, request.params);
    const { trip, member } = await organizerAccess(Parse, input.tripId, user);
    assertWritable(trip);

    let activity: ParseObject;
    let before: ReturnType<typeof snapshotOf> | null = null;
    let was: ReturnType<typeof factsOf> | null = null;
    let dayBefore: string | null = null;
    const timeZone = trip.get('timeZone') as string;
    if (input.activityId) {
      const found = await new Parse.Query('Activity')
        .get(input.activityId, master)
        .catch(() => null);
      if (!found || (found.get('trip') as ParseObject).id !== trip.id)
        throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Activity not found.');
      if (found.get('type') !== input.type) throw invalid('type: An activity keeps its type.');
      activity = found;
      before = snapshotOf(activity);
      was = factsOf(activity);
      dayBefore = utcToZonedDate(activity.get('startAt') as Date, timeZone);
    } else {
      activity = new Parse.Object('Activity');
      activity.set({ trip, type: input.type, createdBy: user });
      activity.setACL(tripAcl(Parse, trip.id!));
    }

    activity.set({
      moduleVersion: getModule(input.type).version,
      title: input.title,
      startAt: new Date(input.startAt),
      allDay: input.allDay,
      participation: input.participation,
      config: input.config,
      status: input.status,
      updatedBy: user,
    });
    assign(activity, 'description', input.description);
    assign(activity, 'easyText', input.easyText);
    assign(activity, 'endAt', input.endAt ? new Date(input.endAt) : undefined);
    assign(activity, 'location', input.location);
    assign(activity, 'art', input.art);
    assign(activity, 'facilities', input.facilities);
    assign(activity, 'wifi', input.wifi);
    assign(activity, 'capacity', input.capacity);
    assign(
      activity,
      'choiceDeadline',
      input.choiceDeadline ? new Date(input.choiceDeadline) : undefined,
    );
    // Every member downloads the whole activity (and LiveQuery sends it on each
    // change): a menu of long dishes in ten languages reached megabytes (S46).
    const size = Buffer.byteLength(JSON.stringify(input));
    if (size > MAX_ACTIVITY_BYTES) throw invalid('config: The activity is too large to save');
    await activity.save(null, master);

    await syncModuleActions(Parse, activity);
    if (before) await invalidateStaleChoices(Parse, deps, activity);
    // *Not today* was about that day: on another day everyone is back in (quiet-helpers.md, 2).
    if (dayBefore && dayBefore !== utcToZonedDate(new Date(input.startAt), timeZone))
      await Parse.Object.destroyAll(
        await findAll(new Parse.Query('StepSkip').equalTo('activity', activity)),
        master,
      );

    const confirm = was
      ? await keepChangeAsk(Parse, {
          trip,
          activity,
          was,
          now: factsOf(activity),
          ask: Boolean(input.askConfirm),
          member,
          user,
        })
      : false;

    const cancelled = input.status === 'cancelled' && before?.status !== 'cancelled';
    await recordChange(Parse, deps, {
      trip,
      activity,
      actor: user,
      actorName: member.get('displayName') as string,
      kind: !before ? 'created' : cancelled ? 'cancelled' : 'updated',
      diff: before ? diffSnapshots(before, snapshotOf(activity)) : {},
      activityTitle: input.title,
      confirm,
    });
    return { activityId: activity.id };
  });

  Parse.Cloud.define('deleteActivity', async (request) => {
    const user = requireUser(Parse, request.user);
    const { activityId } = parseInput(deleteActivityInputSchema, request.params);
    const activity = await new Parse.Query('Activity').get(activityId, master).catch(() => null);
    if (!activity) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Activity not found.');
    const { trip, member } = await organizerAccess(
      Parse,
      (activity.get('trip') as ParseObject).id!,
      user,
    );
    assertWritable(trip);
    // Who hears about it, worked out while the step's RSVP still exists.
    const audience = await stepAudience(Parse, trip, activity, 'notDeclined');

    const actions = await new Parse.Query('Action').equalTo('activity', activity).find(master);
    for (const action of actions) await deleteActionCascade(Parse, action);
    // Meal checks go with their meal; passport stamps and postcards keep what the step was.
    for (const className of [
      'Choice',
      'PodMember',
      'Pod',
      'MealCheck',
      'StepSkip',
      'MealKeep',
      'StepNote',
    ]) {
      const rows = await new Parse.Query(className)
        .equalTo('activity', activity)
        .limit(10_000)
        .find(master);
      await Parse.Object.destroyAll(rows, master);
    }
    await removePlaceStory(Parse, deps, activity);
    // An answered question stays; it is no longer about a step.
    const questions = await new Parse.Query('TripQuestion')
      .equalTo('activity', activity)
      .limit(1000)
      .find(master);
    for (const question of questions) question.unset('activity');
    await Parse.Object.saveAll(questions, master);
    await cancelReminders(Parse, 'activity', activity);

    // Partner links lose the activity; a link with nothing left is revoked.
    const links = await new Parse.Query('PartnerLink')
      .equalTo('trip', trip)
      .doesNotExist('revokedAt')
      .find(master);
    for (const link of links) {
      const remaining = (link.get('activities') as string[]).filter((id) => id !== activity.id);
      if (remaining.length === (link.get('activities') as string[]).length) continue;
      link.set('activities', remaining);
      if (!remaining.length) link.set('revokedAt', new Date());
      await link.save(null, master);
    }

    const title = activity.get('title') as TranslatableText;
    await activity.destroy(master);
    // The step keeps its times in memory after destroy: a deletion this evening
    // is as urgent as a cancellation (the change log leaves its pointer out).
    await recordChange(Parse, deps, {
      trip,
      activity,
      actor: user,
      actorName: member.get('displayName') as string,
      kind: 'deleted',
      activityTitle: title,
      audience,
    });
    return { deleted: true };
  });
}
