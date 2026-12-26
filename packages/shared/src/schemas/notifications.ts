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
] as const;
export type NotificationKind = (typeof notificationKinds)[number];

export function isNotificationKind(value: unknown): value is NotificationKind {
  return (notificationKinds as readonly unknown[]).includes(value);
}

/**
 * The groups a member sets channels for (D2). *Safety and help* always
 * reaches a phone that has notifications on and comes through quiet hours.
 */
export const notificationGroups = ['safety', 'plan', 'reminders', 'chat', 'organizer'] as const;
export type NotificationGroup = (typeof notificationGroups)[number];

/** The groups with switches: every one but *Safety and help*. */
export const switchableGroups = ['plan', 'reminders', 'chat', 'organizer'] as const;
export type SwitchableGroup = (typeof switchableGroups)[number];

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
      return `/trips/${trip}/dashboard`;
    case 'invite_approved':
      return `/trips/${trip}/welcome`;
    case 'menu_published':
      return `/trips/${trip}/plan`;
    case 'location_shared': {
      const share = id(n.payload.shareId);
      return `/trips/${trip}/map${share ? `?person=${share}` : ''}`;
    }
    case 'help_requested': {
      const request = id(n.payload.requestId);
      return `/trips/${trip}/map${request ? `?help=${request}` : ''}`;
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
  lang: string;
  dir: 'ltr' | 'rtl';
}
