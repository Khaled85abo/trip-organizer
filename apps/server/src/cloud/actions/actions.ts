import {
  acknowledgeValueSchema,
  answerConfigSchema,
  answerValueSchema,
  completeActionInputSchema,
  getModule,
  mealConfigSchema,
  objectIdSchema,
  rsvpValueSchema,
  saveActionInputSchema,
  saveChoiceInputSchema,
  ticketedConfigSchema,
  transportConfigSchema,
  isGuideRole,
  pickText,
  touchesNextHours,
  validateAnswers,
  validateMealChoice,
  validateTravelChoice,
  type BusinessError,
  type MealChoice,
  type ModuleType,
  type TranslatableText,
  type TravelChoice,
} from '@trip-organizer/shared';
import { z } from 'zod';
import { assign, deleteActionCascade } from '../activities/activities';
import {
  assertWritable,
  audit,
  firstNameOf,
  keyedLock,
  master,
  memberPrivateAcl,
  organizerAccess,
  type ParseObject,
  type ParseUser,
  requireUser,
  tripAccess,
  type TripAccess,
  tripAcl,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { notify } from '../notify';
import { scheduleActionReminder } from '../reminders';
import type { CloudDeps, ParseSdk } from '../types';

const refuse = (reason: BusinessError) => invalid(reason);

/** The member an answer is for: yourself, or (organizers only) someone on your trip. */
async function resolveSubject(Parse: ParseSdk, access: TripAccess, onBehalfOf?: string) {
  if (!onBehalfOf || onBehalfOf === access.member.id) {
    return { subject: access.member, onBehalf: false };
  }
  if (!access.isOrganizer) throw forbidden('Only organizers can answer for someone else.');
  const subject = await new Parse.Query('TripMember').get(onBehalfOf, master).catch(() => null);
  if (!subject || (subject.get('trip') as ParseObject).id !== access.trip.id)
    throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Member not found.');
  return { subject, onBehalf: true };
}

/** Choices and answers lock at the deadline. Organizers can still change them for a member. */
function assertOpen(action: ParseObject, onBehalf: boolean, now = new Date()) {
  if (onBehalf) return;
  const deadline = action.get('deadline') as Date | undefined;
  if (action.get('closedAt') || (deadline && deadline < now)) throw refuse('DEADLINE_PASSED');
}

/**
 * Whether a member takes part in an activity: they belong to it (`joinsStep`)
 * and are not sitting it out today (docs/plans/quiet-helpers.md, section 2).
 */
export async function isParticipant(Parse: ParseSdk, activity: ParseObject, subject: ParseObject) {
  const sitsOut = await new Parse.Query('StepSkip')
    .equalTo('activity', activity)
    .equalTo('tripMember', subject)
    .first(master);
  return !sitsOut && joinsStep(Parse, activity, subject);
}

/** Whether an activity is a member's: always, unless it is opt-in and they have not said yes. */
export async function joinsStep(Parse: ParseSdk, activity: ParseObject, subject: ParseObject) {
  if (activity.get('participation') !== 'opt_in') return true;
  const rsvp = await new Parse.Query('Action')
    .equalTo('activity', activity)
    .equalTo('moduleKey', 'rsvp')
    .first(master);
  if (!rsvp) return true;
  const response = await new Parse.Query('ActionResponse')
    .equalTo('action', rsvp)
    .equalTo('subject', subject)
    .first(master);
  return (response?.get('value') as { answer?: string } | undefined)?.answer === 'yes';
}

async function upsertResponse(
  Parse: ParseSdk,
  input: {
    action: ParseObject;
    trip: ParseObject;
    subject: ParseObject;
    user: ParseUser;
    onBehalf: boolean;
    value: Record<string, unknown>;
  },
) {
  const existing = await new Parse.Query('ActionResponse')
    .equalTo('action', input.action)
    .equalTo('subject', input.subject)
    .first(master);
  const response = existing ?? new Parse.Object('ActionResponse');
  const previous = existing ? { ...(existing.get('value') as object) } : null;
  response.set({
    action: input.action,
    trip: input.trip,
    subject: input.subject,
    respondedBy: input.user,
    onBehalf: input.onBehalf,
    status: 'done',
    value: input.value,
    at: new Date(),
  });
  response.setACL(
    memberPrivateAcl(Parse, input.trip.id!, input.subject.get('user') as ParseUser | undefined),
  );
  await response.save(null, master);
  return { response, previous };
}

/** The travel choices on a leg: drivers' cars and who rides in them, oldest first. */
async function travelChoices(Parse: ParseSdk, activity: ParseObject) {
  return new Parse.Query('Choice')
    .equalTo('activity', activity)
    .equalTo('kind', 'travel')
    .ascending('updatedAt')
    .include('tripMember')
    .limit(10_000)
    .find(master);
}

const ridesWith = (choice: ParseObject) => (choice.get('value') as TravelChoice).rideWith;

/**
 * A driver who stops driving, or offers fewer seats, keeps the passengers who
 * joined first. The others lose their seat and are asked to choose again.
 */
async function releaseRiders(
  Parse: ParseSdk,
  deps: CloudDeps,
  input: { activity: ParseObject; driver: ParseObject; seats: number; chooseAction: ParseObject },
) {
  const riders = (await travelChoices(Parse, input.activity)).filter(
    (c) => ridesWith(c) === input.driver.id,
  );
  const released = riders.slice(input.seats);
  if (!released.length) return;
  const responses = await new Parse.Query('ActionResponse')
    .equalTo('action', input.chooseAction)
    .containedIn(
      'subject',
      released.map((c) => c.get('tripMember')),
    )
    .find(master);
  await Parse.Object.destroyAll([...responses, ...released], master);
  const trip = await (input.activity.get('trip') as ParseObject).fetch(master);
  const tripTitle = trip.get('title') as TranslatableText;
  const title = input.activity.get('title') as TranslatableText;
  const driver = firstNameOf(input.driver);
  await notify(Parse, deps, {
    users: released.map((c) => (c.get('tripMember') as ParseObject).get('user') as ParseUser),
    trip,
    kind: 'ride_changed',
    urgent: touchesNextHours([
      { startAt: input.activity.get('startAt'), endAt: input.activity.get('endAt') },
    ]),
    startsAt: input.activity.get('startAt') as Date,
    payload: { activity: title, driver, tripId: trip.id, activityId: input.activity.id },
    email: {
      kind: 'rideChanged',
      path: `/trips/${trip.id}?focus=${input.activity.id}`,
      params: (locale) => ({
        trip: pickText(tripTitle, locale),
        activity: pickText(title, locale),
        driver,
      }),
    },
  });
}

/**
 * A driver who sits the leg out does not drive: their car goes, and its
 * passengers are asked to choose again (docs/plans/quiet-helpers.md, section 2).
 */
export async function stopDriving(
  Parse: ParseSdk,
  deps: CloudDeps,
  activity: ParseObject,
  member: ParseObject,
) {
  const mine = (await travelChoices(Parse, activity)).find(
    (c) => (c.get('tripMember') as ParseObject).id === member.id,
  );
  if (!mine || !(mine.get('value') as TravelChoice).drive) return;
  const chooseAction = await new Parse.Query('Action')
    .equalTo('activity', activity)
    .equalTo('moduleKey', getModule('transport').choice!.kind)
    .first(master);
  if (!chooseAction) return;
  await releaseRiders(Parse, deps, { activity, driver: member, seats: 0, chooseAction });
  const answer = await new Parse.Query('ActionResponse')
    .equalTo('action', chooseAction)
    .equalTo('subject', member)
    .first(master);
  await Parse.Object.destroyAll(answer ? [answer, mine] : [mine], master);
}

/** One capacity booking at a time per action or activity, in this process (S42). */
const capacityLock = keyedLock();

export function registerActions(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('saveAction', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveActionInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);
    assertWritable(trip);

    let activity: ParseObject | undefined;
    if (input.activityId) {
      activity =
        (await new Parse.Query('Activity')
          .equalTo('trip', trip)
          .get(input.activityId, master)
          .catch(() => undefined)) ?? undefined;
      if (!activity) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Activity not found.');
    }
    let action: ParseObject;
    if (input.actionId) {
      const found = await new Parse.Query('Action').get(input.actionId, master).catch(() => null);
      if (!found || (found.get('trip') as ParseObject).id !== trip.id)
        throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Action not found.');
      if (found.get('source') !== 'organizer') throw forbidden('Edit this in the activity.');
      action = found;
    } else {
      action = new Parse.Object('Action');
      action.setACL(tripAcl(Parse, trip.id!));
    }
    action.set({
      trip,
      kind: input.kind,
      title: input.title,
      required: input.required,
      audience: { type: activity ? input.audience : 'everyone' },
      fallback: input.fallback,
      source: 'organizer',
      completableBy: ['member', 'organizer'],
      config: input.config ?? {},
    });
    assign(action, 'activity', activity);
    assign(action, 'body', input.body);
    assign(action, 'deadline', input.deadline ? new Date(input.deadline) : undefined);
    if (!input.deadline || new Date(input.deadline) > new Date()) action.unset('closedAt');
    await action.save(null, master);
    await scheduleActionReminder(Parse, action);
    return { actionId: action.id };
  });

  Parse.Cloud.define('deleteAction', async (request) => {
    const user = requireUser(Parse, request.user);
    const { actionId } = parseInput(z.object({ actionId: objectIdSchema }), request.params);
    const action = await new Parse.Query('Action').get(actionId, master).catch(() => null);
    if (!action) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Action not found.');
    assertWritable(
      (await organizerAccess(Parse, (action.get('trip') as ParseObject).id!, user)).trip,
    );
    if (action.get('source') !== 'organizer') throw forbidden('Edit this in the activity.');
    await deleteActionCascade(Parse, action);
    return { deleted: true };
  });

  Parse.Cloud.define('completeAction', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(completeActionInputSchema, request.params);
    const action = await new Parse.Query('Action').get(input.actionId, master).catch(() => null);
    if (!action) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Action not found.');
    const access = await tripAccess(Parse, (action.get('trip') as ParseObject).id!, user);
    assertWritable(access.trip);
    const { subject, onBehalf } = await resolveSubject(Parse, access, input.onBehalfOf);
    const kind = action.get('kind') as string;
    if (kind === 'choose') throw invalid('Make choices with saveChoice.');
    if (kind !== 'acknowledge' && kind !== 'rsvp' && kind !== 'answer')
      throw invalid('This kind of action is not available yet.');
    assertOpen(action, onBehalf);

    const activityRef = action.get('activity') as ParseObject | undefined;
    const activity = activityRef ? await activityRef.fetch(master) : undefined;
    // That it is cancelled is itself something to confirm (docs/plans/close-at-hand.md, section 2).
    if (activity?.get('status') === 'cancelled' && action.get('moduleKey') !== 'change')
      throw refuse('CANCELLED');
    const audience = (action.get('audience') as { type?: string } | undefined)?.type;
    if (audience === 'participants' && activity && !(await isParticipant(Parse, activity, subject)))
      throw refuse('NOT_PARTICIPANT');

    let value: Record<string, unknown>;
    if (kind === 'acknowledge') value = parseInput(acknowledgeValueSchema, input.value);
    else if (kind === 'rsvp') value = parseInput(rsvpValueSchema, input.value);
    else {
      const answers = parseInput(answerValueSchema, input.value);
      const problem = validateAnswers(answerConfigSchema.parse(action.get('config')), answers);
      if (problem) throw invalid(problem);
      value = answers;
    }

    // Opt-in capacity, checked after the write so two people cannot both take the
    // last place, one booking at a time per action (S42).
    const capacity = activity?.get('capacity') as number | undefined;
    const limited =
      kind === 'rsvp' && value.answer === 'yes' && capacity && action.get('moduleKey') === 'rsvp';
    const release = limited ? await capacityLock(`rsvp:${action.id}`) : undefined;
    let responseId: string | undefined;
    try {
      const { response, previous } = await upsertResponse(Parse, {
        action,
        trip: access.trip,
        subject,
        user,
        onBehalf,
        value,
      });
      // Someone already going keeps their place, even after the capacity is lowered.
      const wasGoing = (previous as { answer?: string } | undefined)?.answer === 'yes';
      if (limited && capacity && !wasGoing) {
        const going = await new Parse.Query('ActionResponse')
          .equalTo('action', action)
          .equalTo('value.answer', 'yes')
          .ascending('at')
          .limit(capacity + 50)
          .find(master);
        const place = going.findIndex((r) => r.id === response.id);
        // Not even among the first capacity + 50: full too.
        if (place === -1 || place >= capacity) {
          if (previous) {
            response.set('value', previous);
            await response.save(null, master);
          } else {
            await response.destroy(master);
          }
          throw refuse('FULL');
        }
      }
      responseId = response.id;
    } finally {
      release?.();
    }

    if (onBehalf) {
      await audit(Parse, {
        trip: access.trip,
        actorType: 'user',
        actor: user.id,
        action: 'action.on_behalf',
        target: `${action.id}:${subject.id}`,
      });
    }
    return { responseId };
  });

  /** Booked places per slot: counts only, never who booked (members cannot read others' choices). */
  Parse.Cloud.define('slotAvailability', async (request) => {
    const user = requireUser(Parse, request.user);
    const { activityId } = parseInput(z.object({ activityId: objectIdSchema }), request.params);
    const activity = await new Parse.Query('Activity').get(activityId, master).catch(() => null);
    if (!activity || activity.get('type') !== 'ticketed')
      throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Activity not found.');
    await tripAccess(Parse, (activity.get('trip') as ParseObject).id!, user);
    const choices = await new Parse.Query('Choice')
      .equalTo('activity', activity)
      .equalTo('kind', 'slot')
      .limit(10_000)
      .find(master);
    const booked: Record<string, number> = {};
    for (const c of choices) {
      const slotId = (c.get('value') as { slotId?: string }).slotId;
      if (slotId) booked[slotId] = (booked[slotId] ?? 0) + 1;
    }
    return { booked };
  });

  /**
   * The cars on a shared-ride leg. Everyone on the trip sees who drives, from
   * where and how many seats are left; who rides in a car only its driver,
   * its passengers and the guides see; who is still looking for a seat only
   * drivers and guides see.
   */
  Parse.Cloud.define('rideBoard', async (request) => {
    const user = requireUser(Parse, request.user);
    const { activityId } = parseInput(z.object({ activityId: objectIdSchema }), request.params);
    const activity = await new Parse.Query('Activity').get(activityId, master).catch(() => null);
    if (!activity || activity.get('type') !== 'transport')
      throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Activity not found.');
    const access = await tripAccess(Parse, (activity.get('trip') as ParseObject).id!, user);
    const guide = isGuideRole(access.role);
    const choices = await travelChoices(Parse, activity);
    const me = access.member.id!;
    const memberOf = (c: ParseObject) => c.get('tripMember') as ParseObject;
    const value = (c: ParseObject) => c.get('value') as TravelChoice;
    const drivers = choices.filter((c) => value(c).drive);
    const iDrive = drivers.some((c) => memberOf(c).id === me);
    const cars = drivers.map((c) => {
      const driver = memberOf(c);
      const riders = choices.filter((r) => ridesWith(r) === driver.id).map(memberOf);
      const inside = driver.id === me || riders.some((r) => r.id === me);
      return {
        driverId: driver.id,
        name: firstNameOf(driver),
        seats: value(c).drive!.seats,
        taken: riders.length,
        ...(value(c).drive!.from ? { from: value(c).drive!.from } : {}),
        mine: driver.id === me,
        ...(inside || guide ? { riders: riders.map((r) => firstNameOf(r)) } : {}),
      };
    });
    const looking = choices.filter(
      (c) => value(c).way === 'rideshare' && !value(c).drive && !value(c).rideWith,
    );
    const counts = { group: 0, rideshare: 0, own: 0 };
    for (const c of choices) counts[value(c).way] += 1;
    return {
      cars,
      looking: looking.length,
      ...(iDrive || guide ? { lookingNames: looking.map((c) => firstNameOf(memberOf(c))) } : {}),
      counts,
    };
  });

  Parse.Cloud.define('saveChoice', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveChoiceInputSchema, request.params);
    const activity = await new Parse.Query('Activity')
      .get(input.activityId, master)
      .catch(() => null);
    if (!activity) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Activity not found.');
    const access = await tripAccess(Parse, (activity.get('trip') as ParseObject).id!, user);
    assertWritable(access.trip);
    const { subject, onBehalf } = await resolveSubject(Parse, access, input.onBehalfOf);

    const type = activity.get('type') as ModuleType;
    const choiceSpec = getModule(type).choice;
    if (!choiceSpec) throw invalid('There is nothing to choose here.');
    const chooseAction = await new Parse.Query('Action')
      .equalTo('activity', activity)
      .equalTo('moduleKey', choiceSpec.kind)
      .first(master);
    if (!chooseAction) throw invalid('There is nothing to choose here.');
    if (activity.get('status') === 'cancelled') throw refuse('CANCELLED');
    assertOpen(chooseAction, onBehalf);
    if (!(await isParticipant(Parse, activity, subject))) throw refuse('NOT_PARTICIPANT');

    const value = parseInput(choiceSpec.schema, input.value) as Record<string, unknown>;
    let note: string | undefined;
    let slot: { id: string; capacity: number } | undefined;
    let car: { driver: ParseObject; seats: number } | undefined;
    if (type === 'meal') {
      const config = mealConfigSchema.parse(activity.get('config'));
      const problem = validateMealChoice(config, value as MealChoice);
      if (problem) throw invalid(problem);
      note = config.kitchenNotes ? input.note || undefined : undefined;
    } else if (type === 'ticketed') {
      const config = ticketedConfigSchema.parse(activity.get('config'));
      slot = config.slots.find((s) => s.id === value.slotId);
      if (!slot) throw invalid('That time slot does not exist.');
    } else if (type === 'transport') {
      const config = transportConfigSchema.parse(activity.get('config'));
      const travel = value as TravelChoice;
      const problem = validateTravelChoice(config, travel);
      if (problem) throw invalid(problem);
      if (travel.rideWith) {
        if (travel.rideWith === subject.id) throw invalid('You cannot ride in your own car.');
        const driverChoice = await new Parse.Query('Choice')
          .equalTo('activity', activity)
          .equalTo('kind', 'travel')
          .equalTo(
            'tripMember',
            Object.assign(new Parse.Object('TripMember'), { id: travel.rideWith }),
          )
          .include('tripMember')
          .first(master);
        const seats = (driverChoice?.get('value') as TravelChoice | undefined)?.drive?.seats;
        if (!driverChoice || !seats) throw refuse('FULL');
        car = { driver: driverChoice.get('tripMember') as ParseObject, seats };
      }
    }

    // Places in a car or a slot: write, then check, one booking at a time (S42).
    const release = slot || car ? await capacityLock(`choice:${activity.id}`) : undefined;
    let choice: ParseObject;
    let previous: { value: object; note: string } | null;
    try {
      const existing = await new Parse.Query('Choice')
        .equalTo('activity', activity)
        .equalTo('tripMember', subject)
        .equalTo('kind', choiceSpec.kind)
        .first(master);
      choice = existing ?? new Parse.Object('Choice');
      previous = existing
        ? { value: existing.get('value') as object, note: existing.get('note') as string }
        : null;
      choice.set({
        activity,
        trip: access.trip,
        tripMember: subject,
        kind: choiceSpec.kind,
        value,
      });
      assign(choice, 'note', note);
      choice.setACL(
        memberPrivateAcl(Parse, access.trip.id!, subject.get('user') as ParseUser | undefined),
      );
      await choice.save(null, master);

      if (car) {
        const riders = (await travelChoices(Parse, activity)).filter(
          (c) => ridesWith(c) === car.driver.id,
        );
        if (riders.findIndex((c) => c.id === choice.id) >= car.seats) {
          if (previous) {
            choice.set('value', previous.value);
            await choice.save(null, master);
          } else {
            await choice.destroy(master);
          }
          throw refuse('FULL');
        }
      }
      if (type === 'transport') {
        // Driving fewer seats, or not driving any more: the latest passengers step out.
        const before = (previous?.value as TravelChoice | undefined)?.drive?.seats ?? 0;
        const now = (value as TravelChoice).drive?.seats ?? 0;
        if (now < before)
          await releaseRiders(Parse, deps, { activity, driver: subject, seats: now, chooseAction });
      }

      // Someone who already holds the slot keeps it, even after the capacity is lowered.
      const heldSlot = (previous?.value as { slotId?: string } | undefined)?.slotId;
      if (slot && heldSlot !== slot.id) {
        const taken = await new Parse.Query('Choice')
          .equalTo('activity', activity)
          .equalTo('kind', 'slot')
          .equalTo('value.slotId', slot.id)
          .ascending('updatedAt')
          .limit(slot.capacity + 50)
          .find(master);
        const place = taken.findIndex((c) => c.id === choice.id);
        // Not even among the first capacity + 50: full too.
        if (place === -1 || place >= slot.capacity) {
          if (previous) {
            choice.set('value', previous.value);
            assign(choice, 'note', previous.note);
            await choice.save(null, master);
          } else {
            await choice.destroy(master);
          }
          throw refuse('FULL');
        }
      }
    } finally {
      release?.();
    }

    await upsertResponse(Parse, {
      action: chooseAction,
      trip: access.trip,
      subject,
      user,
      onBehalf,
      value: { choiceId: choice.id },
    });
    if (onBehalf) {
      await audit(Parse, {
        trip: access.trip,
        actorType: 'user',
        actor: user.id,
        action: 'choice.on_behalf',
        target: `${activity.id}:${subject.id}`,
      });
    }
    return { choiceId: choice.id };
  });
}
