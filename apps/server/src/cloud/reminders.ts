import { master, type ParseObject } from './context';
import type { ParseSdk } from './types';

/** Deadline reminders go out a day before (docs/04-features.md#notifications-p2--p3). */
export const REMINDER_LEAD_MS = 24 * 3600_000;

/**
 * Keeps one pending `ScheduledReminder` per action, a day before its deadline.
 * Called whenever an action is saved. A deadline less than a day away gets no
 * reminder: the action already shows as urgent in the app.
 */
export async function scheduleActionReminder(
  Parse: ParseSdk,
  action: ParseObject,
  now = new Date(),
) {
  const pending = await new Parse.Query('ScheduledReminder')
    .equalTo('action', action)
    .equalTo('status', 'pending')
    .find(master);
  const deadline = action.get('deadline') as Date | undefined;
  const sendAt = deadline ? new Date(deadline.getTime() - REMINDER_LEAD_MS) : null;

  if (!sendAt || sendAt <= now || action.get('closedAt') || !action.get('required')) {
    await Parse.Object.destroyAll(pending, master);
    return;
  }
  const [reminder = new Parse.Object('ScheduledReminder'), ...extra] = pending;
  await Parse.Object.destroyAll(extra, master);
  reminder.set({
    trip: action.get('trip'),
    action,
    kind: 'action_deadline',
    sendAt,
    status: 'pending',
    attempts: 0,
    ...(action.get('activity') ? { activity: action.get('activity') } : {}),
  });
  reminder.setACL(new Parse.ACL());
  await reminder.save(null, master);
}

export async function cancelReminders(
  Parse: ParseSdk,
  field: 'action' | 'activity',
  target: ParseObject,
) {
  const pending = await new Parse.Query('ScheduledReminder').equalTo(field, target).find(master);
  await Parse.Object.destroyAll(pending, master);
}
