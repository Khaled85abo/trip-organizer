'use client';

import * as Popover from '@radix-ui/react-popover';
import {
  Bell,
  CircleCheck,
  Info,
  LifeBuoy,
  Star,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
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
  'location_shared',
] as const;
type Kind = (typeof kinds)[number];

/** design/'s notification rows: a round icon whose colour says what kind of news it is. */
const looks: Record<'done' | 'info' | 'warn' | 'new' | 'help', { Icon: LucideIcon; tone: string }> =
  {
    done: { Icon: CircleCheck, tone: 'bg-[#22C55E]' },
    info: { Icon: Info, tone: 'bg-[#3B82F6]' },
    warn: { Icon: TriangleAlert, tone: 'bg-[#F97316]' },
    new: { Icon: Star, tone: 'bg-[#8B5CF6]' },
    help: { Icon: LifeBuoy, tone: 'bg-[#E11D48]' },
  };
const lookOf: Record<Kind, keyof typeof looks> = {
  invite_needs_approval: 'new',
  invite_approved: 'done',
  action_reminder: 'info',
  nudge: 'info',
  activity_changed: 'info',
  activity_cancelled: 'warn',
  choose_again: 'warn',
  consent_withdrawn: 'warn',
  menu_published: 'done',
  partner_status: 'info',
  pod_promoted: 'done',
  ride_changed: 'warn',
  help_requested: 'help',
  location_shared: 'info',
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
      return `/trips/${trip}/dashboard`;
    case 'invite_approved':
      return `/trips/${trip}/welcome`;
    case 'menu_published':
      return `/trips/${trip}/plan`;
    case 'location_shared':
      return `/trips/${trip}/map${n.payload.shareId ? `?person=${n.payload.shareId}` : ''}`;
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
          className="z-50 w-[min(26rem,calc(100vw-2rem))] rounded-[1.75rem] bg-surface-raised p-2 text-text shadow-raised"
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
                const { Icon, tone } = looks[kind ? lookOf[kind] : 'info'];
                const body = (
                  <>
                    <span
                      aria-hidden
                      className={cx(
                        'grid size-10 shrink-0 place-items-center rounded-pill text-[#FFFFFF] shadow-[inset_0_1px_0_#ffffff59,0_6px_14px_-6px_#0000004d]',
                        tone,
                      )}
                    >
                      <Icon className="size-5" strokeWidth={2.4} />
                    </span>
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
