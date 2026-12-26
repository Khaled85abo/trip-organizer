import {
  inQuietHours,
  localeDirection,
  notificationPath,
  quietHoursOf,
  type Language,
  type NotificationKind,
  type NotificationPayload,
  type NotificationPrefs,
  type PushMessage,
} from '@trip-organizer/shared';
import { serverMessages } from '../../i18n/messages';
import { mapLimit, master, type ParseObject, type ParseUser } from '../context';
import type { CloudDeps, ParseSdk } from '../types';
import { vapidKeys } from './keys';
import { sendPush, type PushOutcome } from './send';

/**
 * Phone notifications for `notify()` (docs/plans/web-push.md, section 3.3):
 * the member's live phones, quiet hours by each phone's clock, the bell's
 * title and line in the member's language, and sending.
 */

/** Days a phone stays known after the app was last opened on it. */
export const PHONE_KEPT_DAYS = 60;
/** Phones per account; turning on an eleventh forgets the one unseen longest. */
export const MAX_PHONES = 10;
const SENDS_AT_ONCE = 10;

export interface Phone {
  row: ParseObject;
  endpoint: string;
  p256dh: string;
  auth: string;
  timeZone: string;
}

const phoneOf = (row: ParseObject): Phone => ({
  row,
  endpoint: row.get('endpoint') as string,
  p256dh: row.get('p256dh') as string,
  auth: row.get('auth') as string,
  timeZone: row.get('timeZone') as string,
});

/**
 * Each user's phones whose session is still alive. A phone whose session
 * ended (sign-out, everywhere, the 30-day end, Parse's own expiry) is deleted
 * here too, whatever path ended it.
 */
export async function livePhones(
  Parse: ParseSdk,
  users: ParseUser[],
  now: Date = new Date(),
): Promise<Map<string, Phone[]>> {
  const byUser = new Map<string, Phone[]>();
  if (!users.length) return byUser;
  const rows: ParseObject[] = [];
  for (let i = 0; i < users.length; i += 500) {
    const chunk = users.slice(i, i + 500);
    rows.push(
      ...(await new Parse.Query('PushSubscription')
        .containedIn('user', chunk)
        .limit(chunk.length * MAX_PHONES)
        .find(master)),
    );
  }
  if (!rows.length) return byUser;

  const sessionIds = [...new Set(rows.map((r) => r.get('session') as string))];
  const alive = new Set<string>();
  for (let i = 0; i < sessionIds.length; i += 1000) {
    const chunk = sessionIds.slice(i, i + 1000);
    const sessions = await new Parse.Query(Parse.Session)
      .containedIn('objectId', chunk)
      .limit(chunk.length)
      .find(master);
    for (const s of sessions) {
      const expiresAt = s.get('expiresAt') as Date | undefined;
      if (!expiresAt || expiresAt.getTime() > now.getTime()) alive.add(s.id!);
    }
  }

  const ended: ParseObject[] = [];
  for (const row of rows) {
    if (!alive.has(row.get('session') as string)) {
      ended.push(row);
      continue;
    }
    const userId = (row.get('user') as ParseUser).id!;
    byUser.set(userId, [...(byUser.get(userId) ?? []), phoneOf(row)]);
  }
  if (ended.length) await Parse.Object.destroyAll(ended, master).catch(() => undefined);
  return byUser;
}

/** The phones to wake now: all when urgent, else those outside the member's quiet hours. */
export function phonesToWake(
  phones: Phone[],
  prefs: NotificationPrefs | undefined,
  urgent: boolean,
  now: Date = new Date(),
): Phone[] {
  if (urgent) return phones;
  const quiet = quietHoursOf(prefs);
  return phones.filter((p) => !inQuietHours(quiet, p.timeZone, now));
}

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');

/** The bell's line for a kind (apps/web NotificationBell), in the member's language. */
export function pushLine(kind: NotificationKind, payload: NotificationPayload, locale: Language) {
  const m = serverMessages[locale].push;
  const values = Object.fromEntries(
    Object.entries(payload)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, String(v)]),
  );
  switch (kind) {
    case 'partner_status': {
      if (values.locked) return fill(m.lines.partner_locked, values);
      const status = (
        ['ready', 'on_time', 'delayed', 'arrived', 'info'].includes(values.status ?? '')
          ? values.status
          : 'info'
      ) as keyof typeof m.status;
      return fill(m.lines.partner_status, { ...values, text: values.text || m.status[status] });
    }
    case 'help_requested': {
      const help = ['lost', 'ticket'].includes(values.helpKind ?? '') ? values.helpKind : 'other';
      return fill(m.lines[`help_${help}` as 'help_other'], values);
    }
    case 'chat_private':
      return fill(
        values.side === 'organizers' ? m.lines.chat_to_organizers : m.lines.chat_to_you,
        values,
      );
    default:
      return fill(m.lines[kind], values);
  }
}

/** What replaces what on the phone: one per conversation, step, check, request or share. */
export function pushTag(kind: NotificationKind, payload: NotificationPayload): string | undefined {
  const p = payload;
  switch (kind) {
    case 'chat_private':
      return p.memberId ? `chat-o-${p.tripId}-${p.memberId}` : `chat-o-${p.tripId}`;
    case 'chat_reply':
      return `chat-g-${p.tripId}`;
    case 'safety_check':
      return p.checkId ? `safety-${p.checkId}` : undefined;
    case 'help_requested':
      return p.requestId ? `help-${p.requestId}` : undefined;
    case 'location_shared':
      return p.shareId ? `share-${p.shareId}` : undefined;
    case 'activity_changed':
    case 'activity_cancelled':
    case 'partner_status':
    case 'ride_changed':
    case 'choose_again':
      return p.activityId ? `step-${p.activityId}` : undefined;
    default:
      return undefined;
  }
}

export function pushMessage(input: {
  kind: NotificationKind;
  payload: NotificationPayload;
  tripId?: string | null;
  locale: Language;
  urgent: boolean;
}): PushMessage {
  const path = notificationPath(input) ?? '/trips';
  const tag = pushTag(input.kind, input.payload);
  return {
    title: serverMessages[input.locale].push.titles[input.kind],
    body: pushLine(input.kind, input.payload, input.locale),
    url: `/${input.locale}${path}`,
    ...(tag ? { tag } : {}),
    ...(input.urgent ? { urgent: true } : {}),
    lang: input.locale,
    dir: localeDirection(input.locale),
  };
}

/**
 * Sends each message to its phones, a few at a time. A phone its push service
 * says is gone is forgotten; other failures are logged by `sendPush` and never
 * fail what caused the notification.
 */
export async function deliverPush(
  Parse: ParseSdk,
  deps: CloudDeps,
  sends: { phones: Phone[]; message: PushMessage }[],
): Promise<PushOutcome[]> {
  const jobs = sends.flatMap((s) => s.phones.map((phone) => ({ phone, message: s.message })));
  if (!jobs.length) return [];
  const keys = await vapidKeys(Parse, deps).catch((err: unknown) => {
    deps.logger.warn({ err: (err as Error).message }, 'No key for phone notifications');
    return null;
  });
  if (!keys) return [];
  const gone: ParseObject[] = [];
  const outcomes = await mapLimit(jobs, SENDS_AT_ONCE, async ({ phone, message }) => {
    const outcome = await sendPush(deps, keys, phone, message);
    if (outcome === 'gone') gone.push(phone.row);
    return outcome;
  });
  if (gone.length) await Parse.Object.destroyAll(gone, master).catch(() => undefined);
  return outcomes;
}
