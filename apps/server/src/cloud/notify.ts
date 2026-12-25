import { pickText, type TranslatableText } from '@trip-organizer/shared';
import { emailLocale, renderEmail, type EmailKind, type EmailLocale } from '../email/templates';
import { master, type ParseObject, type ParseUser } from './context';
import type { CloudDeps, ParseSdk } from './types';

/**
 * Notifications (docs/06-architecture.md#notifications): an in-app
 * `Notification` per recipient, delivered live through LiveQuery, and an email
 * in the recipient's language unless they turned email off. Delivery problems
 * are logged and never fail the operation that caused them.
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
] as const;
export type NotificationKind = (typeof notificationKinds)[number];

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
}

export async function notify(Parse: ParseSdk, deps: CloudDeps, input: NotifyInput) {
  const ids = [...new Set(input.users.filter(Boolean).map((u) => u!.id!))];
  if (!ids.length) return;
  const users = await new Parse.Query(Parse.User).containedIn('objectId', ids).find(master);
  const theme = (input.trip?.get('theme') as { id?: string } | undefined)?.id;

  for (const user of users) {
    const locale = emailLocale(user.get('locale'));
    const payload = Object.fromEntries(
      Object.entries(input.payload)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, typeof v === 'object' ? pickText(v, locale) : v]),
    );
    const prefs = (user.get('prefs') ?? {}) as { emailNotifications?: boolean };
    const sendEmail = Boolean(
      input.email && user.get('email') && prefs.emailNotifications !== false,
    );

    const notification = new Parse.Object('Notification');
    notification.set({
      user,
      kind: input.kind,
      payload,
      delivery: { email: sendEmail },
      ...(input.trip ? { trip: input.trip } : {}),
    });
    const acl = new Parse.ACL();
    acl.setReadAccess(user, true);
    notification.setACL(acl);

    try {
      await notification.save(null, master);
      if (sendEmail && input.email) {
        await deps.mailer.send(
          renderEmail({
            kind: input.email.kind,
            to: user.get('email') as string,
            locale,
            themeId: theme,
            link: `${deps.config.WEB_URL}/${locale}${input.email.path}`,
            params: input.email.params(locale),
          }),
        );
      }
    } catch (err) {
      deps.logger.warn({ err: (err as Error).message, kind: input.kind }, 'Notification failed');
    }
  }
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
