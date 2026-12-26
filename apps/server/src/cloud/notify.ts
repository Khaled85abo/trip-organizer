import {
  ALWAYS_URGENT,
  notificationGroup,
  pickText,
  pushAllowed,
  pushBudget,
  wantsChannel,
  worthAPhone,
  type NotificationKind,
  type NotificationPrefs,
  type TranslatableText,
} from '@trip-organizer/shared';
import { emailLocale, renderEmail, type EmailKind, type EmailLocale } from '../email/templates';
import { mapLimit, master, type ParseObject, type ParseUser } from './context';
import {
  deliverPush,
  livePhones,
  phonesToWake,
  pushMessage,
  pushTag,
  recentPushes,
  type Phone,
} from './push/deliver';
import type { CloudDeps, ParseSdk } from './types';

/**
 * Notifications (docs/06-architecture.md#notifications): an in-app
 * `Notification` per recipient, delivered live through LiveQuery; an email in
 * the recipient's language; and a message to each of their phones
 * (docs/plans/web-push.md). Email and phones follow the member's settings for
 * the kind's group, phones also quiet hours by each phone's clock, unless the
 * news is urgent. Only news worth an interruption goes to a phone, within the
 * limits per member (D7–D10); the rest waits in the bell. Delivery problems
 * are logged and never fail the operation that caused them. The kinds, their
 * groups and the limits: packages/shared notifications.
 */
export type { NotificationKind };

export interface NotifyInput {
  users: (ParseUser | undefined)[];
  trip?: ParseObject;
  kind: NotificationKind;
  /** Values for the in-app message; translatable values are picked per recipient. */
  payload: Record<string, string | number | TranslatableText | undefined>;
  email?: {
    kind: EmailKind;
    /** Path inside the web app, without the locale: `/trips/abc`. */
    path: string;
    params: (locale: EmailLocale) => Record<string, string>;
  };
  /**
   * A step in the next 12 hours or under way (D3, D7): wakes the phone, passes
   * the daily limits, and at night comes through for a step before the quiet
   * hours end (`startsAt`). Safety checks and help requests always do.
   */
  urgent?: boolean;
  /** A step within 48 hours: a cancellation is still worth the phone (D7). */
  soon?: boolean;
  /** When the step starts (or started): at night only an early one wakes the phone. */
  startsAt?: Date;
}

/** Emails sent at once for one notification. */
const EMAILS_AT_ONCE = 5;

export async function notify(Parse: ParseSdk, deps: CloudDeps, input: NotifyInput) {
  const ids = [...new Set(input.users.filter(Boolean).map((u) => u!.id!))];
  if (!ids.length) return;
  // Every recipient: a query without a limit stopped at Parse's default of 100,
  // and the rest heard nothing, cancellations included (security-review-2.md, S40).
  const users: ParseUser[] = [];
  for (let i = 0; i < ids.length; i += 1000) {
    const chunk = ids.slice(i, i + 1000);
    users.push(
      ...(await new Parse.Query(Parse.User)
        .containedIn('objectId', chunk)
        .limit(chunk.length)
        .find(master)),
    );
  }
  const theme = (input.trip?.get('theme') as { id?: string } | undefined)?.id;
  const now = new Date();
  const prefsOf = (user: ParseUser) => (user.get('prefs') ?? {}) as NotificationPrefs;
  const group = notificationGroup(input.kind, {
    locked: typeof input.payload.locked === 'string' ? input.payload.locked : undefined,
  });
  const safety = ALWAYS_URGENT.includes(input.kind);
  const urgent = Boolean(input.urgent) || safety;
  // Ids and flags only: what decides the phone, the same for every recipient.
  const plain = Object.fromEntries(
    Object.entries(input.payload).filter(([, v]) => typeof v === 'string' || typeof v === 'number'),
  ) as Record<string, string | number>;
  const tag = pushTag(input.kind, plain);
  const budget = pushBudget(input.kind, plain);
  const variant =
    input.kind === 'partner_status' && plain.status ? String(plain.status) : undefined;
  const phones = worthAPhone(input.kind, plain, { urgent, soon: input.soon })
    ? await livePhones(
        Parse,
        users.filter((u) => wantsChannel(prefsOf(u), group, 'push')),
        now,
      ).catch((err: unknown) => {
        deps.logger.warn({ err: (err as Error).message, kind: input.kind }, 'Phones not found');
        return new Map<string, Phone[]>();
      })
    : new Map<string, Phone[]>();
  const sent = phones.size
    ? await recentPushes(
        Parse,
        users.filter((u) => phones.has(u.id!)),
        now,
      ).catch((err: unknown) => {
        deps.logger.warn(
          { err: (err as Error).message, kind: input.kind },
          'Recent pushes not read',
        );
        return new Map<string, never[]>();
      })
    : new Map<string, never[]>();

  const outgoing = users.map((user) => {
    const locale = emailLocale(user.get('locale'));
    const payload = Object.fromEntries(
      Object.entries(input.payload)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, typeof v === 'object' ? pickText(v, locale) : v]),
    ) as Record<string, string | number>;
    const prefs = prefsOf(user);
    const sendEmail = Boolean(
      input.email && user.get('email') && wantsChannel(prefs, group, 'email'),
    );
    const allowed = pushAllowed(
      sent.get(user.id!) ?? [],
      { kind: input.kind, tag, variant, urgent, safety, budget },
      now,
    );
    const wake = allowed
      ? phonesToWake(
          phones.get(user.id!) ?? [],
          prefs,
          { safety, urgent, startsAt: input.startsAt },
          now,
        )
      : [];

    const notification = new Parse.Object('Notification');
    notification.set({
      user,
      kind: input.kind,
      payload,
      // What went to a phone is recorded for the limits (D8–D10).
      delivery: {
        email: sendEmail,
        push: wake.length > 0,
        ...(wake.length
          ? { urgent, budget, ...(tag ? { tag } : {}), ...(variant ? { variant } : {}) }
          : {}),
      },
      ...(input.trip ? { trip: input.trip } : {}),
    });
    const acl = new Parse.ACL();
    acl.setReadAccess(user, true);
    notification.setACL(acl);
    return { user, locale, payload, sendEmail, wake, notification };
  });

  // In batches, not one request per recipient.
  await Parse.Object.saveAll(
    outgoing.map((o) => o.notification),
    { ...master, batchSize: 50 },
  ).catch((err: unknown) => {
    deps.logger.warn(
      { err: (err as Error).message ?? String(err), kind: input.kind },
      'Some notifications were not saved',
    );
  });

  const toPhones = deliverPush(
    Parse,
    deps,
    outgoing
      .filter((o) => o.wake.length && o.notification.id)
      .map((o) => ({
        phones: o.wake,
        message: pushMessage({
          kind: input.kind,
          payload: o.payload,
          tripId: input.trip?.id ?? null,
          locale: o.locale,
          urgent,
        }),
      })),
  ).catch((err: unknown) => {
    deps.logger.warn(
      { err: (err as Error).message, kind: input.kind },
      'Phone notification failed',
    );
  });

  const email = input.email;
  const byEmail = email
    ? mapLimit(
        outgoing.filter((o) => o.sendEmail && o.notification.id),
        EMAILS_AT_ONCE,
        async ({ user, locale }) => {
          try {
            await deps.mailer.send(
              renderEmail({
                kind: email.kind,
                to: user.get('email') as string,
                locale,
                themeId: theme,
                link: `${deps.config.WEB_URL}/${locale}${email.path}`,
                params: email.params(locale),
              }),
            );
          } catch (err) {
            deps.logger.warn(
              { err: (err as Error).message, kind: input.kind },
              'Notification failed',
            );
          }
        },
      )
    : undefined;
  await Promise.all([toPhones, byEmail]);
}

export function registerNotifications(Parse: ParseSdk) {
  Parse.Cloud.define('markNotificationsRead', async (request) => {
    if (!request.user) throw new Parse.Error(Parse.Error.INVALID_SESSION_TOKEN, 'Sign in first.');
    const ids = request.params.ids as unknown;
    const query = new Parse.Query('Notification')
      .equalTo('user', request.user)
      .doesNotExist('readAt')
      .limit(200);
    if (Array.isArray(ids)) {
      query.containedIn(
        'objectId',
        ids.filter((id): id is string => typeof id === 'string' && /^[A-Za-z0-9]{1,32}$/.test(id)),
      );
    }
    const unread = await query.find(master);
    const now = new Date();
    for (const n of unread) n.set('readAt', now);
    await Parse.Object.saveAll(unread, master);
    return { marked: unread.length };
  });
}
