import {
  isNotificationKind,
  localeDirection,
  type NotificationPayload,
  type NotificationPrefs,
  type PushMessage,
} from '@trip-organizer/shared';
import { master, type ParseObject, type ParseUser } from '../cloud/context';
import { deliverPush, livePhones, phonesToWake, pushMessage } from '../cloud/push/deliver';
import type { CloudDeps, ParseSdk } from '../cloud/types';
import { emailLocale } from '../email/templates';
import { serverMessages } from '../i18n/messages';

/**
 * While you were away (docs/plans/web-push.md, D12). What quiet hours held
 * back from a member's phones (`delivery.held: 'quiet'`, `heldUntil` the end
 * of those hours) and is still unread goes as one push once they are over:
 * its own words for one, "While you were away" for several. Only what quiet
 * hours held: what the limits held stays in the bell. Within 12 hours.
 */
const WITHIN_MS = 12 * 3600_000;

export async function sendAwayPushes(
  { Parse, deps }: { Parse: ParseSdk; deps: CloudDeps },
  now: Date = new Date(),
) {
  // Older than 12 hours: no longer news.
  const stale = await new Parse.Query('Notification')
    .equalTo('delivery.held', 'quiet')
    .lessThan('createdAt', new Date(now.getTime() - WITHIN_MS))
    .limit(1000)
    .find(master);
  for (const n of stale) n.set('delivery', { ...(n.get('delivery') as object), held: 'expired' });
  if (stale.length) await Parse.Object.saveAll(stale, master);

  const due = await new Parse.Query('Notification')
    .equalTo('delivery.held', 'quiet')
    .lessThanOrEqualTo('delivery.heldUntil', now.getTime())
    .doesNotExist('readAt')
    .include('user')
    .ascending('createdAt')
    .limit(1000)
    .find(master);
  const byUser = new Map<string, ParseObject[]>();
  for (const n of due) {
    const id = (n.get('user') as ParseUser).id!;
    byUser.set(id, [...(byUser.get(id) ?? []), n]);
  }

  let sent = 0;
  for (const held of byUser.values()) {
    const user = held[0]!.get('user') as ParseUser;
    const phones = (await livePhones(Parse, [user], now)).get(user.id!) ?? [];
    const awake = phonesToWake(
      phones,
      (user.get('prefs') ?? {}) as NotificationPrefs,
      { safety: false, urgent: false },
      now,
    );
    // Still quiet on every phone (another time zone): next minute. No phone left: nothing to send.
    if (phones.length && !awake.length) continue;
    const report = awake.length
      ? await deliverPush(Parse, deps, [{ phones: awake, message: awayMessage(user, held) }])
      : { sent: 0, failed: [] as string[] };
    if (report.failed.length && !report.sent) continue;
    const newest = held[held.length - 1]!;
    for (const n of held) {
      const delivery = n.get('delivery') as Record<string, unknown>;
      n.set('delivery', {
        ...delivery,
        held: 'sent',
        // Recorded once, on the newest, as one ordinary phone notification (D9).
        ...(n === newest && report.sent
          ? { push: true, urgent: false, budget: 'general', tag: 'away' }
          : {}),
      });
    }
    await Parse.Object.saveAll(held, master);
    if (report.sent) sent += 1;
  }
  return sent;
}

function awayMessage(user: ParseUser, held: ParseObject[]): PushMessage {
  const locale = emailLocale(user.get('locale'));
  const tripIds = [...new Set(held.map((n) => (n.get('trip') as ParseObject | undefined)?.id))];
  const only = held.length === 1 ? held[0]! : null;
  const kind = only?.get('kind') as unknown;
  if (only && isNotificationKind(kind))
    return {
      ...pushMessage({
        kind,
        payload: (only.get('payload') ?? {}) as NotificationPayload,
        tripId: (only.get('trip') as ParseObject | undefined)?.id ?? null,
        locale,
        urgent: false,
      }),
      tag: 'away',
    };
  const m = serverMessages[locale].push.away;
  return {
    title: m.title,
    body: m.body,
    url: tripIds.length === 1 && tripIds[0] ? `/${locale}/trips/${tripIds[0]}` : `/${locale}/trips`,
    tag: 'away',
    lang: locale,
    dir: localeDirection(locale),
  };
}
