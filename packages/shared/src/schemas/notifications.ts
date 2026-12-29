import { z } from 'zod';
import { timeZoneOffsetMs } from '../time';
import { isValidTimeZone } from './common';

/**
 * Notifications (docs/06-architecture.md#notifications, docs/plans/web-push.md):
 * the kinds the server sends, the group each belongs to for the member's
 * settings, the screen each opens, and quiet hours. One list for the server
 * (who hears what, where) and the app (the bell, the settings screen).
 */
export const notificationKinds = [
  'invite_needs_approval',
  'invite_approved',
  'action_reminder',
  'nudge',
  'activity_changed',
  'activity_cancelled',
  'choose_again',
  'consent_withdrawn',
  'menu_published',
  'partner_status',
  'pod_promoted',
  'ride_changed',
  'help_requested',
  'location_shared',
  'chat_private',
  'chat_reply',
  'meal_issue',
  'safety_check',
  'sits_out',
  'mood_check',
  'wants_talk',
  'anniversary',
  'venue_answer',
  'receipt_decided',
] as const;
export type NotificationKind = (typeof notificationKinds)[number];

export function isNotificationKind(value: unknown): value is NotificationKind {
  return (notificationKinds as readonly unknown[]).includes(value);
}

/**
 * The groups a member sets channels for (D2). *Safety and help* always
 * reaches a phone that has notifications on and comes through quiet hours.
 */
export const notificationGroups = [
  'safety',
  'plan',
  'reminders',
  'chat',
  'organizer',
  'memories',
] as const;
export type NotificationGroup = (typeof notificationGroups)[number];

/** The groups with switches: every one but *Safety and help*. */
export const switchableGroups = ['plan', 'reminders', 'chat', 'organizer', 'memories'] as const;
export type SwitchableGroup = (typeof switchableGroups)[number];

/** The groups that never reach a phone, so the settings offer email alone. */
export const emailOnlyGroups: readonly NotificationGroup[] = ['memories'];

const groupOfKind: Record<NotificationKind, NotificationGroup> = {
  safety_check: 'safety',
  help_requested: 'safety',
  location_shared: 'safety',
  activity_changed: 'plan',
  activity_cancelled: 'plan',
  choose_again: 'plan',
  ride_changed: 'plan',
  pod_promoted: 'plan',
  partner_status: 'plan',
  invite_approved: 'plan',
  action_reminder: 'reminders',
  nudge: 'reminders',
  chat_private: 'chat',
  chat_reply: 'chat',
  invite_needs_approval: 'organizer',
  consent_withdrawn: 'organizer',
  menu_published: 'organizer',
  meal_issue: 'organizer',
  venue_answer: 'organizer',
  sits_out: 'organizer',
  wants_talk: 'organizer',
  mood_check: 'reminders',
  receipt_decided: 'reminders',
  anniversary: 'memories',
};

export type NotificationPayload = Record<string, string | number | undefined>;

/** A notification's group. A partner link locked after wrong PINs goes to organizers. */
export function notificationGroup(
  kind: NotificationKind,
  payload: NotificationPayload = {},
): NotificationGroup {
  if (kind === 'partner_status' && payload.locked) return 'organizer';
  return groupOfKind[kind];
}

/**
 * Where a notification leads, inside the app and without the locale: the step
 * on My Trip, or the screen the news is about. Null when it belongs to no trip.
 */
export function notificationPath(n: {
  kind: string;
  payload: NotificationPayload;
  tripId?: string | null;
}): string | null {
  const id = (value: unknown) =>
    typeof value === 'string' && /^[A-Za-z0-9]{1,32}$/.test(value) ? value : null;
  const trip = id(n.payload.tripId) ?? id(n.tripId);
  if (!trip) return null;
  const activity = id(n.payload.activityId);
  switch (n.kind) {
    case 'invite_needs_approval':
      return `/trips/${trip}/people`;
    case 'consent_withdrawn':
    case 'meal_issue':
    case 'sits_out':
      return `/trips/${trip}/dashboard`;
    case 'invite_approved':
      return `/trips/${trip}/welcome`;
    case 'menu_published':
      return `/trips/${trip}/plan`;
    case 'venue_answer':
      return `/trips/${trip}/venues`;
    case 'receipt_decided':
      return `/trips/${trip}/receipts`;
    case 'location_shared': {
      const share = id(n.payload.shareId);
      return `/trips/${trip}/map${share ? `?person=${share}` : ''}`;
    }
    case 'help_requested': {
      const request = id(n.payload.requestId);
      return `/trips/${trip}/map${request ? `?help=${request}` : ''}`;
    }
    case 'anniversary':
      return `/trips/${trip}/capsule`;
    // Someone who wants to talk: straight to their private line.
    case 'wants_talk': {
      const member = id(n.payload.memberId);
      return member ? `/trips/${trip}/chat/organizers/${member}` : `/trips/${trip}/dashboard`;
    }
    case 'chat_private': {
      const member = id(n.payload.memberId);
      return n.payload.side === 'organizers' && member
        ? `/trips/${trip}/chat/organizers/${member}`
        : `/trips/${trip}/chat/organizers`;
    }
    case 'chat_reply': {
      const message = id(n.payload.messageId);
      return `/trips/${trip}/chat/group${message ? `?m=${message}` : ''}`;
    }
    default:
      return activity ? `/trips/${trip}?focus=${activity}` : `/trips/${trip}`;
  }
}

// --- The member's settings (D2, D3) -------------------------------------------

const clockSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

export const quietHoursSchema = z.strictObject({
  on: z.boolean(),
  from: clockSchema,
  to: clockSchema,
});
export type QuietHours = z.infer<typeof quietHoursSchema>;

/** Quiet hours until the member changes them (D3). */
export const DEFAULT_QUIET_HOURS: QuietHours = { on: true, from: '22:00', to: '07:00' };

const channelsSchema = z.strictObject({
  push: z.boolean().optional(),
  email: z.boolean().optional(),
});

/** Per group, phone and email; a missing switch is on. */
export const notifyPrefsSchema = z.strictObject(
  Object.fromEntries(switchableGroups.map((g) => [g, channelsSchema.optional()])) as Record<
    SwitchableGroup,
    z.ZodOptional<typeof channelsSchema>
  >,
);
export type NotifyPrefs = z.infer<typeof notifyPrefsSchema>;

/** The notification part of `_User.prefs`. */
export interface NotificationPrefs {
  /** All email off when false (the switch from before groups existed). */
  emailNotifications?: boolean;
  notify?: NotifyPrefs;
  quietHours?: QuietHours;
}

export type NotificationChannel = 'push' | 'email';

/** Whether the member wants a group on their phones or by email. */
export function wantsChannel(
  prefs: NotificationPrefs | undefined,
  group: NotificationGroup,
  channel: NotificationChannel,
): boolean {
  if (channel === 'email' && prefs?.emailNotifications === false) return false;
  if (group === 'safety') return true;
  return prefs?.notify?.[group]?.[channel] !== false;
}

/** The member's quiet hours, or the default. */
export function quietHoursOf(prefs: NotificationPrefs | undefined): QuietHours {
  const parsed = quietHoursSchema.safeParse(prefs?.quietHours);
  return parsed.success ? parsed.data : DEFAULT_QUIET_HOURS;
}

const minutesOf = (clock: string) => {
  const [h, m] = clock.split(':').map(Number) as [number, number];
  return h * 60 + m;
};

/**
 * Whether `now` falls inside quiet hours on a phone in `timeZone`. Hours may
 * cross midnight (22:00–07:00); the same start and end mean none. An unknown
 * time zone counts as UTC.
 */
export function inQuietHours(quiet: QuietHours, timeZone: string, now: Date = new Date()): boolean {
  if (!quiet.on) return false;
  const from = minutesOf(quiet.from);
  const to = minutesOf(quiet.to);
  if (from === to) return false;
  let offset = 0;
  try {
    offset = timeZoneOffsetMs(now.getTime(), timeZone);
  } catch {
    offset = 0;
  }
  const local = new Date(now.getTime() + offset);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}

/** A change to a step in this many hours from now comes through quiet hours (D3). */
export const URGENT_WITHIN_HOURS = 12;

/**
 * Whether any of these times of a step (before and after a change) falls
 * within the next `URGENT_WITHIN_HOURS`, or the step is under way: such a
 * change is urgent (D3).
 */
export function touchesNextHours(
  spans: { startAt?: Date | string | null; endAt?: Date | string | null }[],
  now: Date = new Date(),
  hours = URGENT_WITHIN_HOURS,
): boolean {
  const from = now.getTime();
  const until = from + hours * 3600_000;
  return spans.some(({ startAt, endAt }) => {
    if (!startAt) return false;
    const start = new Date(startAt).getTime();
    const end = endAt ? new Date(endAt).getTime() : start;
    if (Number.isNaN(start)) return false;
    return start <= until && Math.max(start, Number.isNaN(end) ? start : end) >= from;
  });
}

// --- Phones (docs/plans/web-push.md, section 3.2) ------------------------------

const base64url = (min: number, max: number) =>
  z
    .string()
    .min(min)
    .max(max)
    .regex(/^[A-Za-z0-9_-]+={0,2}$/, 'Not base64url');

/** A phone's push subscription, as `PushSubscription.toJSON()` gives it. */
export const pushSubscriptionInputSchema = z.strictObject({
  endpoint: z.url({ protocol: /^https$/ }).max(1024),
  keys: z.strictObject({
    /** The phone's P-256 public key: 65 bytes. */
    p256dh: base64url(80, 100),
    /** The shared authentication secret: 16 bytes. */
    auth: base64url(16, 32),
  }),
  /** The phone's time zone, for quiet hours by its clock. */
  timeZone: z.string().max(64).refine(isValidTimeZone, 'Unknown time zone'),
});
export type PushSubscriptionInput = z.input<typeof pushSubscriptionInputSchema>;

export const pushEndpointInputSchema = z.strictObject({
  endpoint: z.url({ protocol: /^https$/ }).max(1024),
});

/** What the service worker receives (encrypted for the phone). */
export interface PushMessage {
  title: string;
  body: string;
  /** Messages about the same thing replace each other. */
  tag?: string;
  /** A path inside the app, with its locale. */
  url: string;
  urgent?: boolean;
  /** Shown even while the app is in front: the test the member asked for. */
  show?: boolean;
  lang: string;
  dir: 'ltr' | 'rtl';
}

// --- Not too many (docs/plans/web-push.md, section 3.6, D7–D10) ----------------

/** The only kinds that are always urgent: they pass every limit and quiet hours. */
export const ALWAYS_URGENT: readonly NotificationKind[] = ['safety_check', 'help_requested'];

/** How soon a step is: urgent within 12 hours (or under way), soon within 48. */
export interface Timing {
  urgent: boolean;
  soon?: boolean;
}

/**
 * Which notifications are worth interrupting the member on their phone (D7):
 * `always`; `urgent` (a step in the next 12 hours or under way); `soon` (within
 * 48 hours); or `never` (by email and in the bell only). A phone that buzzes
 * for everything gets ignored, and then the safety check is missed with the rest.
 */
const phoneRule: Record<NotificationKind, 'always' | 'urgent' | 'soon' | 'never'> = {
  safety_check: 'always',
  help_requested: 'always',
  location_shared: 'always',
  activity_changed: 'urgent',
  activity_cancelled: 'soon',
  ride_changed: 'always',
  partner_status: 'urgent',
  choose_again: 'always',
  pod_promoted: 'always',
  action_reminder: 'always',
  nudge: 'always',
  chat_private: 'always',
  chat_reply: 'always',
  meal_issue: 'always',
  // Someone asking to talk is worth a phone; who sits out only when the step is near; the question itself never.
  wants_talk: 'always',
  sits_out: 'urgent',
  mood_check: 'never',
  invite_approved: 'never',
  invite_needs_approval: 'never',
  consent_withdrawn: 'never',
  menu_published: 'never',
  venue_answer: 'never',
  // Money that is on its way is good news, and none that cannot wait.
  receipt_decided: 'never',
  // A trip remembered can wait until the member looks.
  anniversary: 'never',
};

/** A restaurant's live news worth a phone: it is late, or it is ready for you. */
const PHONE_STATUSES = ['delayed', 'ready'];

export function worthAPhone(
  kind: NotificationKind,
  payload: NotificationPayload,
  timing: Timing,
): boolean {
  if (kind === 'partner_status') {
    // A partner link locked after wrong PINs needs the organizer now; a routine
    // "on time" or "arrived" from a restaurant does not need forty phones.
    if (payload.locked) return true;
    return timing.urgent && PHONE_STATUSES.includes(String(payload.status));
  }
  const rule = phoneRule[kind];
  return (
    rule === 'always' ||
    (rule === 'urgent' && timing.urgent) ||
    (rule === 'soon' && (timing.urgent || Boolean(timing.soon)))
  );
}

/**
 * Which daily allowance a phone notification draws on (D9): `free` (it needs
 * the member's answer, or is an organizer's alert: no daily limit, no gap),
 * `chat` (replies and members' messages to organizers: their own allowance,
 * so a lively chat never uses up the reminders'), or `general`.
 */
export type PushBudget = 'free' | 'chat' | 'general';

export function pushBudget(kind: NotificationKind, payload: NotificationPayload): PushBudget {
  switch (kind) {
    case 'choose_again':
    case 'ride_changed':
    case 'meal_issue':
    case 'wants_talk':
      return 'free';
    case 'partner_status':
      return payload.locked ? 'free' : 'general';
    case 'chat_private':
      // An organizer writing to the member needs an answer; members writing to organizers is chat.
      return payload.side === 'member' ? 'free' : 'chat';
    case 'chat_reply':
      return 'chat';
    default:
      return 'general';
  }
}

/** The limits on phone notifications per member (D8–D10). Safety and help have none. */
export const PUSH_LIMITS = {
  /** One about the same thing (same kind, and same status) per this many minutes (D8). */
  sameThingMinutes: 10,
  /** Ordinary ones at least this many minutes after the last one of any kind (D10). */
  gapMinutes: 2,
  /** Ordinary ones in 24 hours, per allowance (D9). */
  generalPerDay: 6,
  chatPerDay: 6,
} as const;

/** A phone notification sent to the member, as recorded on its in-app notification. */
export interface SentPush {
  at: Date;
  kind: string;
  tag?: string;
  /** A restaurant's status: a different one is new news, not the same thing again. */
  variant?: string;
  urgent?: boolean;
  budget?: PushBudget;
}

/**
 * Whether one more phone notification may go to a member now (D8–D10). What
 * is held back still waits in the bell (and comes by email where it does).
 */
export function pushAllowed(
  sent: SentPush[],
  next: {
    kind: string;
    tag?: string;
    variant?: string;
    urgent: boolean;
    safety: boolean;
    budget: PushBudget;
  },
  now: Date = new Date(),
): boolean {
  if (next.safety) return true;
  const ago = (p: SentPush) => now.getTime() - p.at.getTime();
  const minute = 60_000;
  if (
    next.tag &&
    sent.some(
      (p) =>
        p.tag === next.tag &&
        p.kind === next.kind &&
        (p.variant ?? '') === (next.variant ?? '') &&
        ago(p) < PUSH_LIMITS.sameThingMinutes * minute,
    )
  )
    return false;
  if (next.urgent || next.budget === 'free') return true;
  if (sent.some((p) => ago(p) < PUSH_LIMITS.gapMinutes * minute)) return false;
  const limit = next.budget === 'chat' ? PUSH_LIMITS.chatPerDay : PUSH_LIMITS.generalPerDay;
  const used = sent.filter(
    (p) => !p.urgent && (p.budget ?? 'general') === next.budget && ago(p) < 24 * 60 * minute,
  ).length;
  return used < limit;
}

/**
 * When the quiet hours a phone is in now end, or null outside them. At night
 * an urgent change wakes the phone only for a step before then (plus an hour):
 * a step later in the morning is seen when the member wakes (D3, as refined
 * 2026-12-26).
 */
export function quietHoursEnd(
  quiet: QuietHours,
  timeZone: string,
  now: Date = new Date(),
): Date | null {
  if (!inQuietHours(quiet, timeZone, now)) return null;
  let offset = 0;
  try {
    offset = timeZoneOffsetMs(now.getTime(), timeZone);
  } catch {
    offset = 0;
  }
  const local = new Date(now.getTime() + offset);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  const to = minutesOf(quiet.to);
  const wait = to > minute ? to - minute : to + 24 * 60 - minute;
  return new Date(now.getTime() + wait * 60_000 - local.getUTCSeconds() * 1000);
}

/** How long after quiet hours end a step may start and still wake the phone at night. */
export const QUIET_WAKE_MARGIN_MINUTES = 60;

// --- Email that can wait (docs/plans/web-push.md, section 8.1, D11) -----------

/** The digests an email can wait for, instead of going at once. */
export type DigestKind = 'changes' | 'todos' | 'organizer';

/**
 * Whether a notification's email can wait for a digest (D11), and which: plan
 * changes further than 12 hours away (a cancellation further than 48), to-dos
 * (reminders and nudges), and organizers' paperwork. Urgent news, safety and
 * help, and what a member must act on now are emailed at once.
 */
export function emailDigest(
  kind: NotificationKind,
  payload: NotificationPayload,
  timing: Timing,
): DigestKind | null {
  switch (kind) {
    case 'activity_changed':
      return timing.urgent ? null : 'changes';
    case 'activity_cancelled':
      return timing.urgent || timing.soon ? null : 'changes';
    case 'action_reminder':
    case 'nudge':
      return 'todos';
    case 'invite_needs_approval':
    case 'consent_withdrawn':
    case 'menu_published':
      return 'organizer';
    case 'chat_private':
      return payload.side === 'organizers' ? 'organizer' : null;
    default:
      return null;
  }
}

/** How long each digest gathers before it is sent (D11). */
export const DIGEST_TIMING = {
  /** Changes: 30 minutes after the last one, at most 2 hours after the first, every 3 hours at most. */
  changes: { quietMinutes: 30, maxMinutes: 120, everyMinutes: 180 },
  /** Reminders and nudges arriving close together: one email. */
  todos: { quietMinutes: 15, maxMinutes: 15, everyMinutes: 0 },
  /** Organizers: one summary an hour. */
  organizer: { quietMinutes: 60, maxMinutes: 60, everyMinutes: 60 },
} as const;

/** At most this many items in one digest; the rest wait in the bell. */
export const DIGEST_MAX_ITEMS = 40;
