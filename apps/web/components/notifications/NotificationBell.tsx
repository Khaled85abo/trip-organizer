'use client';

import * as Popover from '@radix-ui/react-popover';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { AppIcon, type AppIconState } from '@/components/icons/AppIcon';
import type { AppIconName } from '@/components/icons/catalog';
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
  'location_shared',
  'chat_private',
  'chat_reply',
  'meal_issue',
  'safety_check',
] as const;
type Kind = (typeof kinds)[number];

/**
 * design/'s notification rows: an icon from the library for what the news is
 * about, and its state for what kind of news it is (done: a check; needs a
 * look: a warm badge). The title says it in words too.
 */
const looks: Record<Kind, { icon: AppIconName; state?: AppIconState }> = {
  invite_needs_approval: { icon: 'profile', state: 'attention' },
  invite_approved: { icon: 'my-trip', state: 'completed' },
  action_reminder: { icon: 'schedule' },
  nudge: { icon: 'notifications' },
  activity_changed: { icon: 'schedule' },
  activity_cancelled: { icon: 'activities', state: 'attention' },
  choose_again: { icon: 'menu', state: 'attention' },
  consent_withdrawn: { icon: 'safety', state: 'attention' },
  menu_published: { icon: 'menu' },
  partner_status: { icon: 'restaurant' },
  pod_promoted: { icon: 'confirmed' },
  ride_changed: { icon: 'transport', state: 'attention' },
  help_requested: { icon: 'support', state: 'attention' },
  location_shared: { icon: 'map' },
  chat_private: { icon: 'support', state: 'attention' },
  chat_reply: { icon: 'support' },
  meal_issue: { icon: 'allergies', state: 'attention' },
  safety_check: { icon: 'safety', state: 'attention' },
};

/** Where a notification leads: the activity in the Journey view, or the right organizer page. */
function hrefFor(n: NotificationItem): string | null {
  const trip = n.payload.tripId ?? n.tripId;
  if (!trip) return null;
  const activity = n.payload.activityId;
  switch (n.kind as Kind) {
    case 'invite_needs_approval':
      return `/trips/${trip}/people`;
    case 'consent_withdrawn':
    case 'meal_issue':
      return `/trips/${trip}/dashboard`;
    case 'invite_approved':
      return `/trips/${trip}/welcome`;
    case 'menu_published':
      return `/trips/${trip}/plan`;
    case 'location_shared':
      return `/trips/${trip}/map${n.payload.shareId ? `?person=${n.payload.shareId}` : ''}`;
    case 'help_requested':
      return `/trips/${trip}/map${n.payload.requestId ? `?help=${n.payload.requestId}` : ''}`;
    case 'chat_private':
      return n.payload.side === 'organizers' && n.payload.memberId
        ? `/trips/${trip}/chat/organizers/${n.payload.memberId}`
        : `/trips/${trip}/chat/organizers`;
    case 'chat_reply':
      return `/trips/${trip}/chat/group${n.payload.messageId ? `?m=${n.payload.messageId}` : ''}`;
    default:
      return activity ? `/trips/${trip}?focus=${activity}` : `/trips/${trip}`;
  }
}

/** The in-app notification centre (docs/04-features.md#notifications-p2--p3). */
export function NotificationBell({
  className,
  align = 'end',
}: {
  /** My Trip shows it as a glass button in the top-start corner. */
  className?: string;
  align?: 'start' | 'end';
} = {}) {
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
      side: p.side ?? 'member',
    });
  };

  return (
    <Popover.Root onOpenChange={(open) => !open && unread && markRead.mutate({})}>
      <Popover.Trigger
        ref={triggerRef}
        aria-label={unread ? t('labelUnread', { count: unread }) : t('label')}
        title={t('label')}
        className={cx(
          'relative inline-flex size-11 shrink-0 items-center justify-center rounded-pill',
          className,
        )}
      >
        {/* The library's bell: it swings and carries the count while there is news. */}
        <AppIcon
          name="notifications"
          size="sm"
          state={unread ? 'attention' : 'default'}
          count={unread || undefined}
          live={unread > 0}
        />
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content
          align={align}
          sideOffset={8}
          className="z-50 w-[min(26rem,calc(100vw-2rem))] rounded-card bg-surface-raised p-2 text-text shadow-raised"
        >
          <h2 className="px-3 pb-2 pt-2 text-xl font-extrabold">{t('title')}</h2>
          {data.length === 0 ? (
            <p className="px-3 pb-3 text-sm text-text-muted">{t('empty')}</p>
          ) : (
            <ul className="flex max-h-[60dvh] flex-col overflow-y-auto">
              {data.map((n) => {
                const href = hrefFor(n);
                const kind = (kinds as readonly string[]).includes(n.kind)
                  ? (n.kind as Kind)
                  : null;
                const look: (typeof looks)[Kind] = kind ? looks[kind] : { icon: 'notifications' };
                const body = (
                  <>
                    {/* New news is live; what was read rests. */}
                    <AppIcon name={look.icon} state={look.state} live={!n.readAt} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="font-bold text-text">
                          {kind ? t(`titles.${kind}`) : t('title')}
                        </span>
                        <span className="shrink-0 text-xs text-text-muted">
                          {format.relativeTime(new Date(n.createdAt), now)}
                        </span>
                      </span>
                      <span className="text-sm text-text-muted">{message(n)}</span>
                    </span>
                  </>
                );
                const cls = cx(
                  'flex items-start gap-3 rounded-[1.25rem] px-3 py-2.5',
                  !n.readAt && 'bg-primary-soft/50',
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
          {unread ? (
            <button
              type="button"
              onClick={() => markRead.mutate({})}
              className="mx-auto mb-1 mt-2 flex min-h-10 w-2/3 items-center justify-center rounded-pill text-sm font-bold text-primary ring-1 ring-inset ring-primary/50 hover:bg-primary-soft/40"
            >
              {t('markAllRead')}
            </button>
          ) : null}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
