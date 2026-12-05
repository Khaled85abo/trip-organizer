'use client';

import { Ban, CalendarDays, Check, MapPin, Star } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { pickText } from '@trip-organizer/shared';
import { ActivityTime } from '@/components/activity/ActivityParts';
import { Bubble } from '@/components/art/Bubble';
import { ModuleArt, moduleTone } from '@/components/art/ModuleArt';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useTimeline } from '@/lib/parse/timeline';
import { buildPoints, type Point } from '@/lib/trip/points';

/**
 * The day-by-day list (docs/04-features.md#timeline-list--map-p2--p3), after
 * design/'s "Trip Overview": the plain alternative to the Journey view,
 * reaching every point, with what is done and what still needs the member.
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

  const next = points(days).find((p) => p.phase === 'now' || p.phase === 'next');
  const range = format.dateTimeRange(new Date(data.trip.startDate), new Date(data.trip.endDate), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: data.trip.timeZone,
  });

  return (
    <div className="flex flex-col gap-5">
      {/* design/'s "Trip Overview": the trip, then its days as lists of glossy steps. */}
      <header className="glass flex items-center gap-3 rounded-[1.75rem] p-4 shadow-card">
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-[0.9rem] bg-primary-soft text-primary"
        >
          <CalendarDays className="size-5" strokeWidth={2.2} />
        </span>
        <span className="min-w-0">
          <h1 className="truncate text-xl font-extrabold text-text">
            {pickText(data.trip.title, locale)}
          </h1>
          <p className="text-sm text-text-muted">{range}</p>
        </span>
      </header>

      {days.map(([day, dayPoints], i) => (
        <section key={day} aria-labelledby={`list-${day}`} className="flex flex-col gap-2">
          <h2
            id={`list-${day}`}
            className="glass sticky top-16 z-10 w-fit rounded-pill px-3.5 py-1.5 text-base font-extrabold text-text shadow-card"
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
          <ul className="card flex flex-col divide-y divide-border/60 p-1.5">
            {dayPoints.map((point) => {
              const cancelled = point.activity.status === 'cancelled';
              return (
                <li key={point.activity.id}>
                  <Link
                    href={`/trips/${tripId}/activity/${point.activity.id}`}
                    className={cx(
                      'flex items-center gap-3 rounded-[1.25rem] px-2 py-2.5 transition-colors hover:bg-surface-sunken/50',
                      point.phase === 'past' && 'opacity-75',
                      point.changed && 'ring-2 ring-inset ring-accent/60',
                    )}
                  >
                    <Bubble
                      tone={moduleTone(point.activity.type, point.activity.config)}
                      muted={cancelled || point.phase === 'past'}
                      active={point.phase === 'now'}
                      className="size-12 shrink-0"
                    >
                      <ModuleArt type={point.activity.type} config={point.activity.config} />
                    </Bubble>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span
                        className={cx(
                          'font-bold leading-snug text-text',
                          cancelled && 'text-text-muted line-through',
                        )}
                      >
                        {pickText(point.activity.title, locale)}
                      </span>
                      <span className="text-sm text-text-muted">
                        <ActivityTime activity={point.activity} timeZone={data.trip.timeZone} />
                        {' · '}
                        {tm(`${point.activity.type}.name`)}
                      </span>
                      {point.activity.location ? (
                        <span className="flex items-center gap-1 text-sm text-text-muted">
                          <MapPin aria-hidden className="size-3.5 shrink-0 text-[#8B5CF6]" />
                          <span className="truncate">{point.activity.location.name}</span>
                        </span>
                      ) : null}
                      {point.changed ? (
                        <span className="mt-0.5 w-fit">
                          <Badge tone="primary">{t('new')}</Badge>
                        </span>
                      ) : null}
                    </span>
                    <Status point={point} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <aside className="glass flex items-center gap-3 rounded-[1.75rem] p-4 shadow-card">
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-pill bg-[#FEF3C7] text-[#F59E0B]"
        >
          <Star className="size-5" fill="currentColor" strokeWidth={2} />
        </span>
        <span>
          <span className="block font-extrabold text-text">{t('greatTrip')}</span>
          <span className="block text-sm text-text-muted">
            {next ? t('nextUp', { title: pickText(next.activity.title, locale) }) : t('allDone')}
          </span>
        </span>
      </aside>
    </div>
  );
}

const points = (days: [string, Point[]][]) => days.flatMap(([, p]) => p);

/** The round status at the end of a row, as on the mock-up: done, something to do, or cancelled. */
function Status({ point }: { point: Point }) {
  const t = useTranslations('journey');
  if (point.badge === 'cancelled')
    return (
      <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-danger">
        <Ban aria-hidden className="size-4" />
        {t('cancelled')}
      </span>
    );
  if (point.open.length)
    return (
      <span className="flex shrink-0 flex-col items-center gap-0.5">
        <span
          aria-hidden
          className={cx(
            'size-6 rounded-pill ring-2 ring-inset',
            point.badge === 'deadline' ? 'ring-danger' : 'ring-accent',
          )}
        />
        <span
          className={cx(
            'text-[0.6875rem] font-bold',
            point.badge === 'deadline' ? 'text-danger' : 'text-text-muted',
          )}
        >
          {t('state.action', { count: point.open.length })}
        </span>
      </span>
    );
  if (point.badge === 'done')
    return (
      <span className="grid size-6 shrink-0 place-items-center rounded-pill bg-success text-on-success">
        <Check aria-hidden className="size-4" strokeWidth={3} />
        <span className="sr-only">{t('state.done')}</span>
      </span>
    );
  return null;
}
