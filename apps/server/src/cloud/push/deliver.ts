import {
  localeDirection,
  QUIET_WAKE_MARGIN_MINUTES,
  quietHoursEnd,
  type PushBudget,
  type SentPush,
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
import { sendPush } from './send';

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
  // Parse answers at most 1000 rows (maxLimit): 100 members × 10 phones.
  for (let i = 0; i < users.length; i += 100) {
    const chunk = users.slice(i, i + 100);
    rows.push(
      ...(await new Parse.Query('PushSubscription')
        .containedIn('user', chunk)
        .limit(chunk.length * MAX_PHONES)
        .find(master)),
    );
  }
  for (const phone of await alive(Parse, rows, now)) {
    const userId = (phone.row.get('user') as ParseUser).id!;
    byUser.set(userId, [...(byUser.get(userId) ?? []), phone]);
  }
  return byUser;
}

/** These phones (PushSubscription ids), if their session is still alive: a retry after sign-out sends nothing. */
export async function phonesByIds(
  Parse: ParseSdk,
  ids: string[],
  now: Date = new Date(),
): Promise<Phone[]> {
  const rows: ParseObject[] = [];
  for (let i = 0; i < ids.length; i += 1000) {
    const chunk = ids.slice(i, i + 1000);
    rows.push(
      ...(await new Parse.Query('PushSubscription')
        .containedIn('objectId', chunk)
        .limit(chunk.length)
        .find(master)),
    );
  }
  return alive(Parse, rows, now);
}

/** The phones whose session still exists and has not expired; the others are deleted. */
async function alive(Parse: ParseSdk, rows: ParseObject[], now: Date): Promise<Phone[]> {
  if (!rows.length) return [];
  const sessionIds = [...new Set(rows.map((r) => r.get('session') as string))];
  const live = new Set<string>();
  for (let i = 0; i < sessionIds.length; i += 1000) {
    const chunk = sessionIds.slice(i, i + 1000);
    const sessions = await new Parse.Query(Parse.Session)
      .containedIn('objectId', chunk)
      .limit(chunk.length)
      .find(master);
    for (const s of sessions) {
      const expiresAt = s.get('expiresAt') as Date | undefined;
      if (!expiresAt || expiresAt.getTime() > now.getTime()) live.add(s.id!);
    }
  }
  const ended = rows.filter((r) => !live.has(r.get('session') as string));
  if (ended.length) await Parse.Object.destroyAll(ended, master).catch(() => undefined);
  return rows.filter((r) => live.has(r.get('session') as string)).map(phoneOf);
}

/**
 * The phone notifications each member got in the last day, from their in-app
 * notifications (`delivery.push`), for the limits (D8–D10).
 */
export async function recentPushes(
  Parse: ParseSdk,
  users: ParseUser[],
  now: Date = new Date(),
): Promise<Map<string, SentPush[]>> {
  const byUser = new Map<string, SentPush[]>();
  // Parse answers at most 1000 rows (maxLimit): ten members a query, newest first.
  for (let i = 0; i < users.length; i += 10) {
    const chunk = users.slice(i, i + 10);
    const rows = await new Parse.Query('Notification')
      .containedIn('user', chunk)
      .equalTo('delivery.push', true)
      .greaterThan('createdAt', new Date(now.getTime() - 24 * 3600_000))
      .select('user', 'kind', 'delivery')
      .descending('createdAt')
      .limit(1000)
      .find(master);
    for (const row of rows) {
      const delivery = (row.get('delivery') ?? {}) as {
        tag?: unknown;
        variant?: unknown;
        urgent?: unknown;
        budget?: unknown;
      };
      const userId = (row.get('user') as ParseUser).id!;
      byUser.set(userId, [
        ...(byUser.get(userId) ?? []),
        {
          at: row.createdAt!,
          kind: row.get('kind') as string,
          ...(typeof delivery.tag === 'string' ? { tag: delivery.tag } : {}),
          ...(typeof delivery.variant === 'string' ? { variant: delivery.variant } : {}),
          urgent: delivery.urgent === true,
          ...(['free', 'chat', 'general'].includes(delivery.budget as string)
            ? { budget: delivery.budget as PushBudget }
            : {}),
        },
      ]);
    }
  }
  return byUser;
}

/**
 * The phones to wake now (D3): all for safety and help; outside the member's
 * quiet hours, all; inside them, only for urgent news about a step that starts
 * before the quiet hours end (plus an hour), or urgent news with no step time.
 * A change to tomorrow's 10:00 step made at 23:00 waits for the morning.
 */
export function phonesToWake(
  phones: Phone[],
  prefs: NotificationPrefs | undefined,
  news: { safety: boolean; urgent: boolean; startsAt?: Date },
  now: Date = new Date(),
): Phone[] {
  if (news.safety) return phones;
  const quiet = quietHoursOf(prefs);
  return phones.filter((p) => {
    const end = quietHoursEnd(quiet, p.timeZone, now);
    if (!end) return true;
    if (!news.urgent) return false;
    return (
      !news.startsAt ||
      news.startsAt.getTime() <= end.getTime() + QUIET_WAKE_MARGIN_MINUTES * 60_000
    );
  });
}

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');

/** The bell's line for a kind (apps/web NotificationBell), in the member's language. */
export function pushLine(
  kind: NotificationKind,
  payload: NotificationPayload,
  locale: Language,
): string {
  const line = lineOf(kind, payload, locale);
  // A change everyone is asked to confirm (docs/plans/close-at-hand.md, section 2).
  return payload.confirm ? `${line} ${serverMessages[locale].changes.confirm}` : line;
}

function lineOf(kind: NotificationKind, payload: NotificationPayload, locale: Language) {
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
      // The status's own words, never the partner's free text (D1): the bell shows that.
      return fill(m.lines.partner_status, { ...values, text: m.status[status] });
    }
    case 'help_requested': {
      const help = ['lost', 'ticket'].includes(values.helpKind ?? '') ? values.helpKind : 'other';
      return fill(m.lines[`help_${help}` as 'help_other'], values);
    }
    case 'sits_out': {
      const scope = ['day', 'back'].includes(values.scope ?? '') ? values.scope : 'step';
      return fill(m.lines[`sits_out_${scope}` as 'sits_out_step'], values);
    }
    case 'anniversary':
      return fill(
        values.notes === 'yes' ? m.lines.anniversary_capsule : m.lines.anniversary,
        values,
      );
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
    // A burst of changes to today's plan is one push (D8), whichever steps they touch.
    case 'activity_changed':
    case 'activity_cancelled':
      return p.tripId ? `plan-${p.tripId}` : undefined;
    case 'partner_status':
    case 'ride_changed':
    case 'choose_again':
      return p.activityId ? `step-${p.activityId}` : undefined;
    // One member changing their mind is one push, not several.
    case 'sits_out':
    case 'wants_talk':
      return p.memberId ? `${kind}-${p.memberId}` : undefined;
    case 'meal_issue':
      return p.activityId ? `meal-${p.activityId}` : undefined;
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
): Promise<PushReport> {
  const report: PushReport = { sent: 0, gone: 0, failed: [] };
  const jobs = sends.flatMap((s) => s.phones.map((phone) => ({ phone, message: s.message })));
  if (!jobs.length) return report;
  const keys = await vapidKeys(Parse, deps).catch((err: unknown) => {
    deps.logger.warn({ err: (err as Error).message }, 'No key for phone notifications');
    return null;
  });
  // No key: nothing can be sent now or later; not a failure to retry.
  if (!keys) return report;
  const gone: ParseObject[] = [];
  await mapLimit(jobs, SENDS_AT_ONCE, async ({ phone, message }) => {
    const result = await sendPush(deps, keys, phone, message);
    if (result.outcome === 'sent') report.sent += 1;
    else if (result.outcome === 'gone') {
      report.gone += 1;
      gone.push(phone.row);
    } else {
      report.failed.push(phone.row.id!);
      if (result.retryAfterMs)
        report.retryAfterMs = Math.max(report.retryAfterMs ?? 0, result.retryAfterMs);
    }
  });
  if (gone.length) await Parse.Object.destroyAll(gone, master).catch(() => undefined);
  return report;
}

/** What sending gave: counts, the phones to try again, and how long to wait first. */
export interface PushReport {
  sent: number;
  gone: number;
  /** PushSubscription ids whose push service failed: try them again later. */
  failed: string[];
  retryAfterMs?: number;
}
