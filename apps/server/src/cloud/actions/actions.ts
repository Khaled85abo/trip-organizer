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
  validateAnswers,
  validateMealChoice,
  type BusinessError,
  type MealChoice,
  type ModuleType,
} from '@trip-organizer/shared';
import { z } from 'zod';
import { assign, deleteActionCascade } from '../activities/activities';
import {
  audit,
  master,
  memberPrivateAcl,
  organizerAccess,
  requireUser,
  tripAccess,
  tripAcl,
  type ParseObject,
  type ParseUser,
  type TripAccess,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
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

/** Whether a member takes part in an activity: always, unless it is opt-in and they have not said yes. */
export async function isParticipant(Parse: ParseSdk, activity: ParseObject, subject: ParseObject) {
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

export function registerActions(Parse: ParseSdk, _deps: CloudDeps) {
  Parse.Cloud.define('saveAction', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveActionInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);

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
    await organizerAccess(Parse, (action.get('trip') as ParseObject).id!, user);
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
    const { subject, onBehalf } = await resolveSubject(Parse, access, input.onBehalfOf);
    const kind = action.get('kind') as string;
    if (kind === 'choose') throw invalid('Make choices with saveChoice.');
    if (kind !== 'acknowledge' && kind !== 'rsvp' && kind !== 'answer')
      throw invalid('This kind of action is not available yet.');
    assertOpen(action, onBehalf);

    const activityRef = action.get('activity') as ParseObject | undefined;
    const activity = activityRef ? await activityRef.fetch(master) : undefined;
    if (activity?.get('status') === 'cancelled') throw refuse('CANCELLED');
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

    const { response, previous } = await upsertResponse(Parse, {
      action,
      trip: access.trip,
      subject,
      user,
      onBehalf,
      value,
    });

    // Opt-in capacity, checked after the write so two people cannot both take the last place.
    const capacity = activity?.get('capacity') as number | undefined;
    if (
      kind === 'rsvp' &&
      value.answer === 'yes' &&
      capacity &&
      action.get('moduleKey') === 'rsvp'
    ) {
      const going = await new Parse.Query('ActionResponse')
        .equalTo('action', action)
        .equalTo('value.answer', 'yes')
        .ascending('at')
        .limit(capacity + 50)
        .find(master);
      const place = going.findIndex((r) => r.id === response.id);
      if (place >= capacity) {
        if (previous) {
          response.set('value', previous);
          await response.save(null, master);
        } else {
          await response.destroy(master);
        }
        throw refuse('FULL');
      }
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
    return { responseId: response.id };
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

  Parse.Cloud.define('saveChoice', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveChoiceInputSchema, request.params);
    const activity = await new Parse.Query('Activity')
      .get(input.activityId, master)
      .catch(() => null);
    if (!activity) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Activity not found.');
    const access = await tripAccess(Parse, (activity.get('trip') as ParseObject).id!, user);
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
    if (type === 'meal') {
      const config = mealConfigSchema.parse(activity.get('config'));
      const problem = validateMealChoice(config, value as MealChoice);
      if (problem) throw invalid(problem);
      note = config.kitchenNotes ? input.note || undefined : undefined;
    } else if (type === 'ticketed') {
      const config = ticketedConfigSchema.parse(activity.get('config'));
      slot = config.slots.find((s) => s.id === value.slotId);
      if (!slot) throw invalid('That time slot does not exist.');
    }

    const existing = await new Parse.Query('Choice')
      .equalTo('activity', activity)
      .equalTo('tripMember', subject)
      .equalTo('kind', choiceSpec.kind)
      .first(master);
    const choice = existing ?? new Parse.Object('Choice');
    const previous = existing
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

    if (slot) {
      const taken = await new Parse.Query('Choice')
        .equalTo('activity', activity)
        .equalTo('kind', 'slot')
        .equalTo('value.slotId', slot.id)
        .ascending('updatedAt')
        .limit(slot.capacity + 50)
        .find(master);
      if (taken.findIndex((c) => c.id === choice.id) >= slot.capacity) {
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
