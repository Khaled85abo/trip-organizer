'use client';

import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef } from 'react';
import { isStepArt, pickText, stampOpen } from '@trip-organizer/shared';
import { activityArt, ModuleArt, type ArtKind } from '@/components/art/ModuleArt';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHero } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { useCloud } from '@/lib/parse/cloud';
import { passportKey, usePassportStamps } from '@/lib/parse/companions';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { buildPoints, type Point } from '@/lib/trip/points';
import { didStepTodo, earlyChooser } from '@/lib/passport/rules';
import { InkStamp } from './InkStamp';
import { StampButton } from './StampButton';

/**
 * The trip passport (docs/plans/day-companions.md, section 8): one stamp
 * space per step, each stamped one pressed with the step's illustration, the
 * date and the place. It belongs to the member alone; there is no
 * leaderboard. A to-do completed for a step that has begun stamps it too.
 */
export function PassportScreen({ tripId }: { tripId: string }) {
  const t = useTranslations('passport');
  const { data, isPending } = useTimeline(tripId);
  if (isPending) return <Skeleton className="h-96 rounded-card" />;
  if (!data) return <EmptyState title={t('loadError')} />;
  if (!data.trip.settings.passport)
    return (
      <EmptyState
        illustration={<ModuleArt kind="camera" live />}
        title={t('off')}
        body={t('offBody')}
      />
    );
  return <Passport timeline={data} />;
}

function Passport({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('passport');
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const tripId = timeline.trip.id;
  const tz = timeline.trip.timeZone;
  const { data: stamps } = usePassportStamps();
  const stamp = useCloud('stampPassport', [passportKey]);
  const points = useMemo(
    () => buildPoints(timeline, now).filter((p) => p.joined && p.activity.status !== 'cancelled'),
    [timeline, now],
  );
  const byStep = new Map(
    (stamps ?? []).filter((s) => s.tripId === tripId).map((s) => [s.activityId, s]),
  );

  // A to-do done for a step that has begun stamps it, once per visit.
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (!stamps) return;
    for (const p of points) {
      const done = didStepTodo(p);
      const begun = now.getTime() >= Date.parse(p.activity.startAt) - 30 * 60_000;
      if (!done || !begun || byStep.has(p.activity.id) || tried.current.has(p.activity.id))
        continue;
      tried.current.add(p.activity.id);
      stamp.mutate({ tripId, activityId: p.activity.id, source: 'todo' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamps, points]);

  const days = new Map<string, Point[]>();
  for (const p of points) days.set(p.day, [...(days.get(p.day) ?? []), p]);
  const stampedCount = points.filter((p) => byStep.has(p.activity.id)).length;
  const date = (iso: string) =>
    format.dateTime(new Date(iso), { day: 'numeric', month: 'short', timeZone: tz });

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHero
        art="camera"
        title={t('title')}
        tagline={t('tagline')}
        actions={
          <p className="text-lg font-extrabold text-text">
            {t('count', { stamped: stampedCount, total: points.length })}
          </p>
        }
      />
      {earlyChooser(points) ? (
        <div className="flex items-center gap-4 rounded-card bg-[color-mix(in_srgb,#b8860b_10%,var(--color-surface-raised))] p-4">
          <InkStamp
            id={`early-${tripId}`}
            art="check"
            date={t('early')}
            place={null}
            rare
            className="size-20 shrink-0"
          />
          <div>
            <p className="font-extrabold text-text">{t('early')}</p>
            <p className="text-sm text-text-muted">{t('earlyBody')}</p>
          </div>
        </div>
      ) : null}
      {[...days].map(([day, list]) => (
        <section key={day} aria-labelledby={`passport-${day}`} className="flex flex-col gap-3">
          <h3 id={`passport-${day}`} className="px-1 text-lg font-extrabold text-text">
            {format.dateTime(new Date(`${day}T12:00:00Z`), {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              timeZone: 'UTC',
            })}
          </h3>
          <ul className="grid grid-cols-3 gap-2 sm:gap-3">
            {list.map((p) => {
              const s = byStep.get(p.activity.id);
              const art: ArtKind = s && isStepArt(s.art) ? s.art : activityArt(p.activity);
              const title = pickText(p.activity.title, locale);
              return (
                <li
                  key={p.activity.id}
                  className="card flex flex-col items-center gap-2 p-3 text-center"
                >
                  {s ? (
                    <InkStamp
                      id={p.activity.id}
                      art={art}
                      date={date(s.at)}
                      place={s.place}
                      rare={Boolean(s.rare)}
                      fresh={Date.now() - Date.parse(s.at) < 10_000}
                      className="w-full max-w-32"
                    />
                  ) : (
                    <div className="grid aspect-square w-full max-w-32 place-items-center rounded-full border-2 border-dashed border-border">
                      <ModuleArt kind={art} className="size-1/2 opacity-25 grayscale" />
                    </div>
                  )}
                  <p className="line-clamp-2 text-xs font-semibold text-text sm:text-sm">{title}</p>
                  {s?.rare ? (
                    <p className="text-xs font-bold text-[#8a6508]">{t(`rare.${s.rare}`)}</p>
                  ) : null}
                  {!s && stampOpen(p.activity, now) ? (
                    <StampButton tripId={tripId} activity={p.activity} passportOn now={now} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="text-sm text-text-muted">{t('privacy')}</p>
    </div>
  );
}
