import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUIET_HOURS,
  inQuietHours,
  notificationGroup,
  notificationGroups,
  notificationKinds,
  notificationPath,
  notifyPrefsSchema,
  pushSubscriptionInputSchema,
  quietHoursOf,
  touchesNextHours,
  wantsChannel,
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
