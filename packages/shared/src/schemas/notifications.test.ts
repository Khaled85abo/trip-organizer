import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUIET_HOURS,
  emailDigest,
  inQuietHours,
  notificationGroup,
  notificationGroups,
  notificationKinds,
  notificationPath,
  notifyPrefsSchema,
  pushAllowed,
  pushBudget,
  pushSubscriptionInputSchema,
  quietHoursEnd,
  quietHoursOf,
  touchesNextHours,
  wantsChannel,
  worthAPhone,
  type SentPush,
} from './notifications';

/** Notifications (docs/plans/web-push.md): groups, screens, settings and quiet hours. */
describe('notification groups and screens', () => {
  it('puts every kind in a group and gives every kind a screen on its trip', () => {
    for (const kind of notificationKinds) {
      expect(notificationGroups).toContain(notificationGroup(kind));
      expect(notificationPath({ kind, payload: { tripId: 'T1' } })).toMatch(
        /^\/trips\/T1(\/|\?|$)/,
      );
    }
    expect(notificationGroup('safety_check')).toBe('safety');
    expect(notificationGroup('partner_status')).toBe('plan');
    expect(notificationGroup('partner_status', { locked: 'yes' })).toBe('organizer');
  });

  it('leads where the bell always led, and never off the site', () => {
    expect(
      notificationPath({ kind: 'activity_changed', payload: { tripId: 'T', activityId: 'A' } }),
    ).toBe('/trips/T?focus=A');
    expect(
      notificationPath({
        kind: 'chat_private',
        payload: { tripId: 'T', side: 'organizers', memberId: 'M' },
      }),
    ).toBe('/trips/T/chat/organizers/M');
    expect(
      notificationPath({ kind: 'chat_private', payload: { tripId: 'T', side: 'member' } }),
    ).toBe('/trips/T/chat/organizers');
    expect(
      notificationPath({ kind: 'help_requested', payload: { requestId: 'R' }, tripId: 'T' }),
    ).toBe('/trips/T/map?help=R');
    expect(notificationPath({ kind: 'nudge', payload: {} })).toBeNull();
    // An id that is not one is dropped, not pasted into the path.
    expect(
      notificationPath({
        kind: 'activity_changed',
        payload: { tripId: '//evil.test', activityId: 'A' },
      }),
    ).toBeNull();
    expect(
      notificationPath({ kind: 'chat_reply', payload: { tripId: 'T', messageId: 'x&y=1' } }),
    ).toBe('/trips/T/chat/group');
  });
});

describe('channels', () => {
  it('is on unless switched off; safety always reaches a phone; email off means all email', () => {
    expect(wantsChannel(undefined, 'plan', 'push')).toBe(true);
    expect(wantsChannel({ notify: { chat: { push: false } } }, 'chat', 'push')).toBe(false);
    expect(wantsChannel({ notify: { chat: { push: false } } }, 'chat', 'email')).toBe(true);
    expect(wantsChannel({ notify: { plan: { push: false } } }, 'safety', 'push')).toBe(true);
    expect(wantsChannel({ emailNotifications: false }, 'safety', 'email')).toBe(false);
    expect(wantsChannel({ emailNotifications: false }, 'plan', 'push')).toBe(true);
  });

  it('accepts only known groups and switches', () => {
    expect(notifyPrefsSchema.safeParse({ plan: { push: false } }).success).toBe(true);
    expect(notifyPrefsSchema.safeParse({ safety: { push: false } }).success).toBe(false);
    expect(notifyPrefsSchema.safeParse({ plan: { sms: true } }).success).toBe(false);
  });
});

describe('quiet hours', () => {
  const at = (iso: string) => new Date(iso);

  it('defaults to 22:00–07:00 and ignores a malformed setting', () => {
    expect(quietHoursOf(undefined)).toEqual(DEFAULT_QUIET_HOURS);
    expect(quietHoursOf({ quietHours: { on: true, from: '25:00', to: '07:00' } })).toEqual(
      DEFAULT_QUIET_HOURS,
    );
  });

  it('crosses midnight by the phone’s clock', () => {
    const quiet = DEFAULT_QUIET_HOURS;
    // 21:30 UTC is 22:30 in Stockholm (winter) and 00:30 in Damascus (UTC+3).
    expect(inQuietHours(quiet, 'Europe/Stockholm', at('2027-01-10T21:30:00Z'))).toBe(true);
    expect(inQuietHours(quiet, 'Asia/Damascus', at('2027-01-10T21:30:00Z'))).toBe(true);
    expect(inQuietHours(quiet, 'America/New_York', at('2027-01-10T21:30:00Z'))).toBe(false);
    // 06:59 is quiet, 07:00 is not.
    expect(inQuietHours(quiet, 'UTC', at('2027-01-10T06:59:00Z'))).toBe(true);
    expect(inQuietHours(quiet, 'UTC', at('2027-01-10T07:00:00Z'))).toBe(false);
  });

  it('holds within a day, and not when off or empty', () => {
    const nap = { on: true, from: '13:00', to: '15:00' };
    expect(inQuietHours(nap, 'UTC', at('2027-01-10T14:00:00Z'))).toBe(true);
    expect(inQuietHours(nap, 'UTC', at('2027-01-10T16:00:00Z'))).toBe(false);
    expect(inQuietHours({ ...nap, on: false }, 'UTC', at('2027-01-10T14:00:00Z'))).toBe(false);
    expect(
      inQuietHours({ on: true, from: '09:00', to: '09:00' }, 'UTC', at('2027-01-10T09:00:00Z')),
    ).toBe(false);
  });

  it('counts a step within 12 hours, or under way, as urgent', () => {
    const now = at('2027-06-01T12:00:00Z');
    const hours = (h: number) => new Date(now.getTime() + h * 3600_000);
    expect(touchesNextHours([{ startAt: hours(11) }], now)).toBe(true);
    expect(touchesNextHours([{ startAt: hours(13) }], now)).toBe(false);
    expect(touchesNextHours([{ startAt: hours(-1), endAt: hours(1) }], now)).toBe(true);
    expect(touchesNextHours([{ startAt: hours(-3), endAt: hours(-1) }], now)).toBe(false);
    // Moved from tonight to next week: still urgent for those planning on tonight.
    expect(touchesNextHours([{ startAt: hours(8) }, { startAt: hours(24 * 7) }], now)).toBe(true);
  });
});

describe('a phone’s subscription', () => {
  const valid = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
    keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
    timeZone: 'Europe/Stockholm',
  };
  it('accepts what a browser gives and refuses the rest', () => {
    expect(pushSubscriptionInputSchema.safeParse(valid).success).toBe(true);
    for (const bad of [
      { ...valid, endpoint: 'http://fcm.googleapis.com/x' },
      { ...valid, endpoint: 'javascript:alert(1)' },
      { ...valid, keys: { ...valid.keys, auth: 'not base64!' } },
      { ...valid, timeZone: 'Mars/Olympus' },
      { ...valid, extra: 1 },
    ])
      expect(pushSubscriptionInputSchema.safeParse(bad).success).toBe(false);
  });
});

describe('not too many on the phone (D7–D10)', () => {
  const later = { urgent: false };
  const tomorrow = { urgent: false, soon: true };
  const today = { urgent: true, soon: true };

  it('sends to the phone only what is worth an interruption', () => {
    expect(worthAPhone('safety_check', {}, later)).toBe(true);
    expect(worthAPhone('chat_private', {}, later)).toBe(true);
    expect(worthAPhone('action_reminder', {}, later)).toBe(true);
    // A lost seat needs a new choice, whenever the step is.
    expect(worthAPhone('ride_changed', {}, later)).toBe(true);
    // Re-planning next week: by email and in the bell, not forty buzzing phones.
    expect(worthAPhone('activity_changed', {}, tomorrow)).toBe(false);
    expect(worthAPhone('activity_changed', {}, today)).toBe(true);
    // Cancelled for tomorrow afternoon: the phone, but as ordinary news.
    expect(worthAPhone('activity_cancelled', {}, tomorrow)).toBe(true);
    expect(worthAPhone('activity_cancelled', {}, later)).toBe(false);
    expect(worthAPhone('partner_status', { status: 'delayed' }, today)).toBe(true);
    expect(worthAPhone('partner_status', { status: 'ready' }, today)).toBe(true);
    for (const status of ['on_time', 'arrived', 'info'])
      expect(worthAPhone('partner_status', { status }, today)).toBe(false);
    expect(worthAPhone('partner_status', { locked: 'yes' }, later)).toBe(true);
    for (const kind of [
      'invite_approved',
      'invite_needs_approval',
      'consent_withdrawn',
      'menu_published',
    ] as const)
      expect(worthAPhone(kind, {}, today)).toBe(false);
  });

  it('draws on the right allowance', () => {
    expect(pushBudget('choose_again', {})).toBe('free');
    expect(pushBudget('chat_private', { side: 'member' })).toBe('free');
    expect(pushBudget('chat_private', { side: 'organizers' })).toBe('chat');
    expect(pushBudget('chat_reply', {})).toBe('chat');
    expect(pushBudget('partner_status', { locked: 'yes' })).toBe('free');
    expect(pushBudget('location_shared', {})).toBe('general');
    expect(pushBudget('nudge', {})).toBe('general');
  });

  const now = new Date('2027-06-18T12:00:00Z');
  const minutesAgo = (m: number, extra: Partial<SentPush> = {}): SentPush => ({
    at: new Date(now.getTime() - m * 60_000),
    kind: 'nudge',
    budget: 'general',
    ...extra,
  });
  const reply = {
    kind: 'chat_reply',
    tag: 'chat-g-T',
    urgent: false,
    safety: false,
    budget: 'chat' as const,
  };
  const ordinary = {
    kind: 'action_reminder',
    urgent: false,
    safety: false,
    budget: 'general' as const,
  };

  it('sends one about the same thing every 10 minutes, but new news at once', () => {
    expect(
      pushAllowed(
        [minutesAgo(5, { kind: 'chat_reply', tag: 'chat-g-T', budget: 'chat' })],
        reply,
        now,
      ),
    ).toBe(false);
    expect(
      pushAllowed(
        [minutesAgo(11, { kind: 'chat_reply', tag: 'chat-g-T', budget: 'chat' })],
        reply,
        now,
      ),
    ).toBe(true);
    const changed = minutesAgo(3, { kind: 'activity_changed', tag: 'plan-T', urgent: true });
    const next = { tag: 'plan-T', urgent: true, safety: false, budget: 'general' as const };
    // Five of today's steps moved in a row: one push, the rest in the bell.
    expect(pushAllowed([changed], { ...next, kind: 'activity_changed' }, now)).toBe(false);
    // Changed, then cancelled minutes later: the cancellation still rings.
    expect(pushAllowed([changed], { ...next, kind: 'activity_cancelled' }, now)).toBe(true);
    // "Ready for you", then "Running late": a changed status is new news.
    const ready = minutesAgo(4, {
      kind: 'partner_status',
      tag: 'step-A',
      variant: 'ready',
      urgent: true,
    });
    const status = {
      kind: 'partner_status',
      tag: 'step-A',
      urgent: true,
      safety: false,
      budget: 'general' as const,
    };
    expect(pushAllowed([ready], { ...status, variant: 'ready' }, now)).toBe(false);
    expect(pushAllowed([ready], { ...status, variant: 'delayed' }, now)).toBe(true);
  });

  it('keeps 2 minutes between ordinary ones and a daily allowance each; urgent, free and safety pass', () => {
    expect(pushAllowed([minutesAgo(1)], ordinary, now)).toBe(false);
    expect(pushAllowed([minutesAgo(3)], ordinary, now)).toBe(true);
    const day = [30, 90, 200, 400, 700, 1000].map((m) => minutesAgo(m));
    expect(pushAllowed(day, ordinary, now)).toBe(false);
    expect(pushAllowed(day.slice(1), ordinary, now)).toBe(true);
    // A lively chat has its own allowance: it never uses up the reminders'.
    const chats = day.map((p) => ({ ...p, kind: 'chat_reply', budget: 'chat' as const }));
    expect(pushAllowed(chats, ordinary, now)).toBe(true);
    expect(pushAllowed(chats, { ...reply, tag: 'chat-g-U' }, now)).toBe(false);
    // Older than a day, or urgent: not counted.
    expect(pushAllowed([...day.slice(1), minutesAgo(1500)], ordinary, now)).toBe(true);
    expect(pushAllowed([...day.slice(1), minutesAgo(60, { urgent: true })], ordinary, now)).toBe(
      true,
    );
    const urgent = {
      kind: 'activity_cancelled',
      tag: 'plan-B',
      urgent: true,
      safety: false,
      budget: 'general' as const,
    };
    expect(pushAllowed([...day, minutesAgo(1)], urgent, now)).toBe(true);
    // An organizer writing to the member: needs an answer, no gap, no daily limit.
    const toMember = {
      kind: 'chat_private',
      tag: 'chat-o-T-M',
      urgent: false,
      safety: false,
      budget: 'free' as const,
    };
    expect(pushAllowed([...day, minutesAgo(1)], toMember, now)).toBe(true);
    const safety = {
      kind: 'safety_check',
      tag: 'safety-C',
      urgent: true,
      safety: true,
      budget: 'general' as const,
    };
    expect(
      pushAllowed(
        [minutesAgo(1, { kind: 'safety_check', tag: 'safety-C', urgent: true })],
        safety,
        now,
      ),
    ).toBe(true);
  });

  it('knows when the quiet hours a phone is in will end', () => {
    const quiet = DEFAULT_QUIET_HOURS;
    // 23:30 in Stockholm (summer, UTC+2): quiet until 07:00, seven and a half hours on.
    const end = quietHoursEnd(quiet, 'Europe/Stockholm', new Date('2027-06-18T21:30:00Z'));
    expect(end?.toISOString()).toBe('2027-06-19T05:00:00.000Z');
    // 05:00 there: until 07:00 the same morning.
    expect(
      quietHoursEnd(quiet, 'Europe/Stockholm', new Date('2027-06-19T03:00:00Z'))?.toISOString(),
    ).toBe('2027-06-19T05:00:00.000Z');
    expect(quietHoursEnd(quiet, 'Europe/Stockholm', new Date('2027-06-19T10:00:00Z'))).toBeNull();
  });
});

describe('emails that can wait (D11)', () => {
  it('gathers what can wait, and keeps urgent news, safety and what needs acting on at once', () => {
    const later = { urgent: false };
    expect(emailDigest('activity_changed', {}, later)).toBe('changes');
    expect(emailDigest('activity_changed', {}, { urgent: true })).toBeNull();
    expect(emailDigest('activity_cancelled', {}, later)).toBe('changes');
    expect(emailDigest('activity_cancelled', {}, { urgent: false, soon: true })).toBeNull();
    expect(emailDigest('action_reminder', {}, later)).toBe('todos');
    expect(emailDigest('nudge', {}, later)).toBe('todos');
    expect(emailDigest('invite_needs_approval', {}, later)).toBe('organizer');
    expect(emailDigest('menu_published', {}, later)).toBe('organizer');
    expect(emailDigest('chat_private', { side: 'organizers' }, later)).toBe('organizer');
    // An organizer writing to the member: the member hears at once.
    expect(emailDigest('chat_private', { side: 'member' }, later)).toBeNull();
    for (const kind of [
      'safety_check',
      'help_requested',
      'choose_again',
      'ride_changed',
      'invite_approved',
    ] as const)
      expect(emailDigest(kind, {}, later)).toBeNull();
  });
});
