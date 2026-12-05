'use client';

import * as Popover from '@radix-ui/react-popover';
import { Bell } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useCloud } from '@/lib/parse/cloud';
import {
  notificationsKey,
  useNotifications,
  type NotificationItem,
} from '@/lib/parse/notifications';
import { usePortalContainer } from '@/lib/theme/usePortalContainer';

const kinds = [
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
] as const;
type Kind = (typeof kinds)[number];

/** Where a notification leads: the activity in the Journey view, or the right organizer page. */
function hrefFor(n: NotificationItem): string | null {
  const trip = n.payload.tripId ?? n.tripId;
  if (!trip) return null;
  const activity = n.payload.activityId;
  switch (n.kind as Kind) {
    case 'invite_needs_approval':
      return `/trips/${trip}/people`;
    case 'consent_withdrawn':
      return `/trips/${trip}/dashboard`;
    case 'invite_approved':
      return `/trips/${trip}/welcome`;
    case 'menu_published':
      return `/trips/${trip}/plan`;
    case 'help_requested':
      return `/trips/${trip}/map${n.payload.requestId ? `?help=${n.payload.requestId}` : ''}`;
    default:
      return activity ? `/trips/${trip}?focus=${activity}` : `/trips/${trip}`;
  }
}

/** The in-app notification centre (docs/04-features.md#notifications-p2--p3). */
export function NotificationBell() {
  const t = useTranslations('notifications');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const { data = [] } = useNotifications();
  const markRead = useCloud<{ ids?: string[] }>('markNotificationsRead', [notificationsKey]);
  const [triggerRef, container] = usePortalContainer();
  const unread = data.filter((n) => !n.readAt).length;

  const message = (n: NotificationItem) => {
    const kind = (kinds as readonly string[]).includes(n.kind) ? (n.kind as Kind) : null;
    if (!kind) return t('generic');
    const p = Object.fromEntries(Object.entries(n.payload).map(([k, v]) => [k, String(v)]));
    if (kind === 'partner_status') {
      if (p.locked) return t('partnerLocked', { partner: p.partner ?? '' });
      return t('partner_status', {
        partner: p.partner ?? '',
        activity: p.activity ?? '',
        text:
          p.text ??
          t(
            `statusKinds.${(['ready', 'on_time', 'delayed', 'arrived', 'info'].includes(p.status ?? '') ? p.status : 'info') as 'info'}`,
          ),
      });
    }
    return t(`kinds.${kind}`, {
      name: p.name ?? '',
      trip: p.trip ?? '',
      activity: p.activity ?? '',
      action: p.action ?? '',
      organizer: p.organizer ?? '',
      partner: p.partner ?? '',
      pod: p.pod ?? '',
      driver: p.driver ?? '',
      helpKind: p.helpKind ?? 'other',
    });
  };

  return (
    <Popover.Root onOpenChange={(open) => !open && unread && markRead.mutate({})}>
      <Popover.Trigger
        ref={triggerRef}
        aria-label={unread ? t('labelUnread', { count: unread }) : t('label')}
        title={t('label')}
        className="glass relative inline-flex size-10 shrink-0 items-center justify-center rounded-pill text-text hover:bg-surface-raised"
      >
        <Bell aria-hidden className="size-[1.125rem]" strokeWidth={1.75} />
        {unread ? (
          <span
            aria-hidden
            className="bg-cta absolute -end-1 -top-1 grid min-w-5 place-items-center rounded-pill px-1 text-xs font-extrabold text-on-cta"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[min(24rem,calc(100vw-2rem))] rounded-card bg-surface-raised p-2 text-text shadow-raised"
        >
          <h2 className="px-3 pb-2 pt-1 font-display text-lg">{t('title')}</h2>
          {data.length === 0 ? (
            <p className="px-3 pb-3 text-sm text-text-muted">{t('empty')}</p>
          ) : (
            <ul className="flex max-h-[60dvh] flex-col overflow-y-auto">
              {data.map((n) => {
                const href = hrefFor(n);
                const body = (
                  <>
                    <span className="text-sm">{message(n)}</span>
                    <span className="text-xs text-text-muted">
                      {format.relativeTime(new Date(n.createdAt), now)}
                    </span>
                  </>
                );
                const cls = cx(
                  'flex flex-col gap-0.5 rounded-control px-3 py-2',
                  !n.readAt && 'bg-primary-soft/60',
                );
                return (
                  <li key={n.id}>
                    {href ? (
                      <Popover.Close asChild>
                        <Link href={href} className={cx(cls, 'hover:bg-text/8')}>
                          {body}
                        </Link>
                      </Popover.Close>
                    ) : (
                      <div className={cls}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
