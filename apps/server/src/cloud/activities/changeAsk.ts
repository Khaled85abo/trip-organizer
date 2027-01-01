import {
  changeDeadline,
  changedParts,
  type ChangeAsk,
  type StepFacts,
} from '@trip-organizer/shared';
import {
  findAll,
  master,
  memberPrivateAcl,
  type ParseObject,
  type ParseUser,
  tripAcl,
} from '../context';
import { scheduleActionReminder } from '../reminders';
import type { ParseSdk } from '../types';
import { deleteActionCascade } from './activities';

/**
 * The question an important change asks (docs/plans/close-at-hand.md, section
 * 2): one `acknowledge` action per step, `moduleKey: 'change'`, so To do, the
 * dashboard, nudges, reminders and the phone's outbox treat it like any other.
 * Another change replaces it and asks everyone again; a change back to what it
 * was ends it, unless somebody has already confirmed what came between.
 * True when the group is asked.
 */
export async function keepChangeAsk(
  Parse: ParseSdk,
  input: {
    trip: ParseObject;
    activity: ParseObject;
    was: StepFacts;
    now: StepFacts;
    /** The organizer's switch; a question still open asks again without it. */
    ask: boolean;
    /** Who made the change: they have seen it. */
    member: ParseObject;
    user: ParseUser;
  },
  at = new Date(),
): Promise<boolean> {
  const { trip, activity, was, now } = input;
  if (!changedParts(was, now).length) return false;
  const before = await new Parse.Query('Action')
    .equalTo('activity', activity)
    .equalTo('moduleKey', 'change')
    .first(master);
  const open = before && !before.get('closedAt') ? (before.get('config') as ChangeAsk) : null;
  const first = open?.first ?? was;
  let confirmed = Boolean(open?.confirmed);
  if (before) {
    if (open && !confirmed) {
      const answers = await findAll(new Parse.Query('ActionResponse').equalTo('action', before));
      confirmed = answers.some((r) => !(r.get('value') as { own?: boolean } | undefined)?.own);
    }
    await deleteActionCascade(Parse, before);
  }
  const backAgain = open && !confirmed && !changedParts(first, now).length;
  const deadline = changeDeadline(was, now, at);
  if ((!input.ask && !open) || backAgain || !deadline || trip.get('status') === 'draft')
    return false;

  const action = new Parse.Object('Action');
  action.set({
    trip,
    activity,
    kind: 'acknowledge',
    required: true,
    audience: {
      type: activity.get('participation') === 'opt_in' ? 'participants' : 'everyone',
    },
    fallback: { type: 'keep_open' },
    source: 'change',
    moduleKey: 'change',
    completableBy: ['member', 'organizer'],
    config: { was, now, first, ...(confirmed ? { confirmed } : {}) } satisfies ChangeAsk,
    deadline,
  });
  action.setACL(tripAcl(Parse, trip.id!));
  await action.save(null, master);
  await scheduleActionReminder(Parse, action, at);

  const seen = new Parse.Object('ActionResponse');
  seen.set({
    action,
    trip,
    subject: input.member,
    respondedBy: input.user,
    onBehalf: false,
    status: 'done',
    // Not a confirm of theirs: they made the change.
    value: { own: true },
    at,
  });
  seen.setACL(memberPrivateAcl(Parse, trip.id!, input.user));
  await seen.save(null, master);
  return true;
}
