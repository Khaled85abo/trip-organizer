'use client';

import { Ban, Check, Clock } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { pickText } from '@trip-organizer/shared';
import { ActivityTime, YourPart } from '@/components/activity/ActivityParts';
import { ModuleIcon } from '@/components/activity/ModuleIcon';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useTimeline } from '@/lib/parse/timeline';
import { buildPoints, type Point } from '@/lib/trip/points';

/**
 * The day-by-day list (docs/04-features.md#timeline-list--map-p2--p3): the
 * plain alternative to the Journey view, reaching every point and action.
 */
export function ListView({ tripId }: { tripId: string }) {
  const t = useTranslations('journey');
  const tm = useTranslations('modules');
  const locale = useLocale();
  const format = useFormatter();
  const { data, isPending } = useTimeline(tripId);
  const days = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, Point[]>();
    for (const p of buildPoints(data)) map.set(p.day, [...(map.get(p.day) ?? []), p]);
    return [...map];
  }, [data]);

  if (isPending) return <Skeleton className="h-96" />;
  if (!data || !days.length) return <EmptyState title={t('emptyTitle')} body={t('emptyMember')} />;

  return (
    <div className="flex flex-col gap-6">
      {days.map(([day, points], i) => (
        <section key={day} aria-labelledby={`list-${day}`} className="flex flex-col gap-2">
          <h2
            id={`list-${day}`}
            className="sticky top-16 z-10 -mx-1 bg-background/90 px-1 py-2 font-display text-2xl backdrop-blur"
          >
            {t('dayMarker', {
              day: format.dateTime(new Date(`${day}T12:00:00Z`), {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                timeZone: 'UTC',
              }),
              n: i + 1,
            })}
          </h2>
          <ul className="flex flex-col gap-2">
            {points.map((point) => (
              <li key={point.activity.id}>
                <Link
                  href={`/trips/${tripId}/activity/${point.activity.id}`}
                  className={cx(
                    'card flex gap-3 p-4 transition-transform hover:-translate-y-0.5',
                    point.phase === 'past' && 'opacity-75',
                    point.changed && 'ring-2 ring-accent/70',
                  )}
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-pill bg-primary-soft text-on-primary-soft">
                    <ModuleIcon
                      type={point.activity.type}
                      config={point.activity.config}
                      className="size-5"
                    />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
                      <ActivityTime activity={point.activity} timeZone={data.trip.timeZone} />
                      <span>· {tm(`${point.activity.type}.name`)}</span>
                    </span>
                    <span
                      className={cx(
                        'font-semibold',
                        point.activity.status === 'cancelled' && 'line-through',
                      )}
                    >
                      {pickText(point.activity.title, locale)}
                    </span>
                    {point.activity.location ? (
                      <span className="text-sm text-text-muted">
                        {point.activity.location.name}
                      </span>
                    ) : null}
                    <YourPart point={point} timeline={data} />
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    {point.badge === 'cancelled' ? (
                      <Badge tone="danger">
                        <Ban aria-hidden className="size-3" />
                        {t('cancelled')}
                      </Badge>
                    ) : point.open.length ? (
                      <Badge tone={point.badge === 'deadline' ? 'danger' : 'accent'}>
                        <Clock aria-hidden className="size-3" />
                        {t('state.action', { count: point.open.length })}
                      </Badge>
                    ) : point.badge === 'done' ? (
                      <Badge tone="success">
                        <Check aria-hidden className="size-3" />
                        {t('state.done')}
                      </Badge>
                    ) : null}
                    {point.changed ? <Badge tone="primary">{t('new')}</Badge> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
