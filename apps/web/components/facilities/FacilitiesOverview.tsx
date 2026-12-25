'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  calendarDays,
  coverage,
  facilitiesFor,
  facilityAt,
  facilityKinds,
  needsOf,
  pickText,
  utcToZonedDate,
  type FacilityKind,
} from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { activityArt, activityTone, ModuleArt } from '@/components/art/ModuleArt';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useTimeline, type TimelineActivity } from '@/lib/parse/timeline';
import { FacilityRow } from './FacilitiesSection';
import { FacilityIcon, StatusGlyph } from './meta';

/**
 * Access and health for the whole trip
 * (docs/04-features.md#facilities-for-access-and-health): what the group
 * always has with it, then day by day what each step offers, for the
 * facilities the member picks. It opens on the member's own needs, so a
 * member who needs a toilet close by sees at a glance where there is one.
 */
const fallbackKinds: FacilityKind[] = ['toilet', 'stepFree', 'seating', 'firstAid'];

export function FacilitiesOverview({ tripId }: { tripId: string }) {
  const t = useTranslations('facilities');
  const locale = useLocale();
  const format = useFormatter();
  const { data, isPending } = useTimeline(tripId);
  const [chosen, setChosen] = useState<FacilityKind[] | null>(null);

  const steps = useMemo(
    () => (data?.activities ?? []).filter((a) => a.status !== 'cancelled'),
    [data],
  );
  const mine = useMemo(() => facilitiesFor(needsOf(data?.profile?.accessibility)), [data]);
  // Chips: the member's own needs, and whatever the organizer described somewhere.
  const offered = useMemo(
    () =>
      facilityKinds.filter(
        (kind) => mine.includes(kind) || steps.some((s) => facilityAt(s.facilities, kind)),
      ),
    [mine, steps],
  );

  if (isPending) return <Skeleton className="h-64" />;
  // A failed refresh keeps what was loaded (offline, say): only nothing at all is an error.
  if (!data) return <EmptyState title={t('loadError')} />;

  const shown = chosen ?? (mine.length ? mine : fallbackKinds.filter((k) => offered.includes(k)));
  const chips = offered.length ? offered : fallbackKinds;
  const support = data.trip.settings.groupSupport ?? [];
  const tz = data.trip.timeZone;

  const days = calendarDays(
    utcToZonedDate(new Date(data.trip.startDate), tz),
    utcToZonedDate(new Date(data.trip.endDate), tz),
  )
    .map((date, i) => ({
      date,
      n: i + 1,
      steps: steps.filter((s) => utcToZonedDate(new Date(s.startAt), tz) === date),
    }))
    .filter((d) => d.steps.length);

  const toggle = (kind: FacilityKind) =>
    setChosen((current) => {
      const base = current ?? shown;
      return base.includes(kind) ? base.filter((k) => k !== kind) : [...base, kind];
    });

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <PageHero art="care" title={t('overview.title')} tagline={t('overview.tagline')} />

      <section aria-labelledby="group-support" className="flex flex-col gap-3">
        <SectionHeading
          id="group-support"
          title={t('overview.groupTitle')}
          hint={t('overview.groupHint')}
        />
        <div className="card p-4 sm:p-5">
          {support.length ? (
            <ul className="flex flex-col divide-y divide-border/60">
              {support.map((entry) => (
                <FacilityRow key={entry.kind} kind={entry.kind} entry={entry} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-text-muted">
              {data.me.isOrganizer ? (
                <>
                  {t('overview.groupEmptyOrganizer')}{' '}
                  <Link href={`/trips/${tripId}/settings`} className="font-bold text-primary">
                    {t('overview.groupEdit')}
                  </Link>
                </>
              ) : (
                t('overview.groupEmpty')
              )}
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="by-step" className="flex flex-col gap-4">
        <SectionHeading
          id="by-step"
          title={t('overview.stepsTitle')}
          hint={mine.length ? t('overview.stepsHintMine') : t('overview.stepsHint')}
        />
        <div
          role="group"
          aria-label={t('overview.chipsLabel')}
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {chips.map((kind) => {
            const on = shown.includes(kind);
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(kind)}
                className={cx(
                  'relative flex shrink-0 items-center gap-2 rounded-pill py-1 ps-1 pe-3.5 text-sm font-bold transition-colors',
                  on
                    ? 'bg-surface-raised text-text shadow-card ring-2 ring-inset ring-primary'
                    : 'bg-surface/70 text-text-muted ring-1 ring-inset ring-border/70',
                )}
              >
                <FacilityIcon kind={kind} className="size-8" />
                {t(`kinds.${kind}`)}
                {mine.includes(kind) ? <span className="sr-only">{t('mattersToYou')}</span> : null}
              </button>
            );
          })}
        </div>

        {shown.length ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {shown.map((kind) => {
              const c = coverage(steps, kind);
              const total = steps.length || 1;
              return (
                <li key={kind} className="card flex flex-col gap-1.5 p-3">
                  <span className="flex items-center gap-2">
                    <FacilityIcon kind={kind} className="size-8 [&_svg]:size-4" />
                    <span className="min-w-0 text-sm font-bold leading-tight text-text">
                      {t(`kinds.${kind}`)}
                    </span>
                  </span>
                  <span className="text-xs text-text-muted">
                    {t('overview.coverage', { yes: c.yes, total: steps.length })}
                  </span>
                  <span
                    aria-hidden
                    className="flex h-1.5 overflow-hidden rounded-pill bg-surface-sunken"
                  >
                    <span className="bg-success" style={{ width: `${(c.yes / total) * 100}%` }} />
                    <span
                      className="bg-warning"
                      style={{ width: `${(c.limited / total) * 100}%` }}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}

        {days.map((day) => (
          <div key={day.date} className="flex flex-col gap-2">
            <h3 className="px-1 text-lg font-extrabold text-text">
              {t('overview.day', { n: day.n })} ·{' '}
              {format.dateTime(new Date(`${day.date}T12:00:00Z`), {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                timeZone: 'UTC',
              })}
            </h3>
            <ul className="flex flex-col gap-2">
              {day.steps.map((step) => (
                <StepRow
                  key={step.id}
                  tripId={tripId}
                  step={step}
                  kinds={shown}
                  time={
                    step.allDay
                      ? t('overview.allDay')
                      : format.dateTime(new Date(step.startAt), {
                          timeStyle: 'short',
                          timeZone: tz,
                        })
                  }
                  title={pickText(step.title, locale)}
                />
              ))}
            </ul>
          </div>
        ))}
        {!days.length ? <p className="text-text-muted">{t('overview.noSteps')}</p> : null}
      </section>
    </div>
  );
}

function StepRow({
  tripId,
  step,
  kinds,
  time,
  title,
}: {
  tripId: string;
  step: TimelineActivity;
  kinds: FacilityKind[];
  time: string;
  title: string;
}) {
  const t = useTranslations('facilities');
  const described = kinds.flatMap((kind) => {
    const entry = facilityAt(step.facilities, kind);
    return entry ? [{ kind, status: entry.status }] : [];
  });
  const unknown = kinds.length - described.length;
  const walk = [
    step.facilities?.terrain ? t(`terrains.${step.facilities.terrain}`) : null,
    step.facilities?.walkMeters ? t('walk', { meters: step.facilities.walkMeters }) : null,
  ].filter(Boolean);
  return (
    <li>
      <Link
        href={`/trips/${tripId}/activity/${step.id}`}
        className="card flex flex-col gap-2 p-3 transition-transform active:scale-[0.99] sm:flex-row sm:items-center"
      >
        <span className="flex min-w-0 flex-1 items-center gap-3">
          <Bubble tone={activityTone(step)} className="size-11 shrink-0">
            <ModuleArt kind={activityArt(step)} />
          </Bubble>
          <span className="min-w-0">
            <span className="block text-xs font-bold tabular-nums text-text-muted">{time}</span>
            <span className="block truncate font-bold text-text">{title}</span>
            {walk.length ? (
              <span className="block text-xs text-text-muted">{walk.join(' · ')}</span>
            ) : null}
          </span>
        </span>
        {described.length ? (
          <ul className="flex flex-wrap items-center gap-1.5 ps-14 sm:ps-0">
            {described.map(({ kind, status }) => (
              <li
                key={kind}
                className="relative flex items-center gap-1 rounded-pill bg-surface-sunken/60 py-0.5 ps-0.5 pe-1"
                title={`${t(`kinds.${kind}`)}: ${t(`status.${status}`)}`}
              >
                <FacilityIcon kind={kind} className="size-6 [&_svg]:size-3.5" />
                <StatusGlyph status={status} />
                <span className="sr-only">
                  {t(`kinds.${kind}`)}: {t(`status.${status}`)}
                </span>
              </li>
            ))}
            {unknown ? (
              <li className="px-1 text-xs font-semibold text-text-muted">
                {t('overview.notDescribed', { count: unknown })}
              </li>
            ) : null}
          </ul>
        ) : kinds.length ? (
          <p className="ps-14 text-xs font-semibold text-text-muted sm:ps-0">
            {t('overview.nothingDescribed')}
          </p>
        ) : null}
      </Link>
    </li>
  );
}
