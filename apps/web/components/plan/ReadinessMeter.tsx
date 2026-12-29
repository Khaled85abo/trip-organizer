'use client';

import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { countryInfo, countryOfTimeZone, pickText, type TripHoliday } from '@trip-organizer/shared';
import { AppIcon } from '@/components/icons/AppIcon';
import { Button } from '@/components/ui/Button';
import { SectionHeading } from '@/components/ui/PageHero';
import { Link } from '@/i18n/navigation';
import { checkPlan, type CompletionAction, type Finding } from '@/lib/plan/checker';
import { cloud, useCloud } from '@/lib/parse/cloud';
import { useFacilityNeeds } from '@/lib/parse/facilities';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { timelineKey, type Timeline } from '@/lib/parse/timeline';

/**
 * The readiness meter on the dashboard (docs/plans/day-companions.md,
 * section 7): *Ready to go*, or the things to look at that the plan checker
 * found, each with *Open the step* and *That's fine*. A dismissed finding
 * stays dismissed for every organizer until its step changes.
 */
export function ReadinessMeter({
  timeline,
  actions,
}: {
  timeline: Timeline;
  actions: CompletionAction[];
}) {
  const t = useTranslations('planChecker');
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 5 * 60_000 });
  const { sessionToken } = useParseSession();
  const tripId = timeline.trip.id;
  const tz = timeline.trip.timeZone;
  const { data: holidays } = useQuery({
    queryKey: ['trip', tripId, 'holidays'],
    staleTime: 60 * 60_000,
    queryFn: () =>
      cloud<{ enabled: boolean; holidays: TripHoliday[] }>(
        'tripHolidays',
        { tripId },
        sessionToken,
      ),
  });
  const { data: needs } = useFacilityNeeds(tripId, true);
  const dismiss = useCloud('dismissPlanCheck', [timelineKey(tripId)]);
  const code = countryOfTimeZone(tz);
  const findings = useMemo(
    () =>
      checkPlan({
        activities: timeline.activities,
        timeZone: tz,
        destinationGeo: timeline.trip.destinationGeo,
        country: countryInfo(code),
        countryCode: code,
        holidays: holidays?.holidays ?? [],
        needs: needs?.needs ?? null,
        actions,
        dismissed: timeline.trip.planChecksDismissed ?? [],
        now,
      }),
    [timeline, tz, code, holidays, needs, actions, now],
  );

  const titleOf = (id: string | null | undefined) => {
    const a = timeline.activities.find((x) => x.id === id);
    return a ? pickText(a.title, locale) : '';
  };
  const day = (iso: string) =>
    format.dateTime(new Date(`${iso}T12:00:00Z`), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });
  const time = (iso: string) =>
    format.dateTime(new Date(iso), { hour: 'numeric', minute: '2-digit', timeZone: tz });
  const when = (iso: string) =>
    format.dateTime(new Date(iso), {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: tz,
    });
  const text = (f: Finding) => {
    const v = f.values;
    const common = { step: titleOf(f.activityId), previous: titleOf(f.previousId) };
    switch (f.kind) {
      case 'holiday':
        return t('kinds.holiday', { date: day(String(v.date)), name: String(v.name) });
      case 'eve':
        return t('kinds.eve', { date: day(String(v.date)), eve: String(v.eve) });
      case 'friday':
        return t('kinds.friday', { date: day(String(v.date)) });
      case 'afterSunset':
        return t('kinds.afterSunset', { ...common, time: time(String(v.time)) });
      case 'choicesMissing':
        return t('kinds.choicesMissing', {
          ...common,
          missing: Number(v.missing),
          when: when(String(v.when)),
        });
      case 'tightTransfer':
        return t('kinds.tightTransfer', { ...common, need: Number(v.need), gap: Number(v.gap) });
      case 'longWalk':
        return t('kinds.longWalk', { ...common, km: Number(v.km), count: Number(v.count) });
      case 'stairs':
      case 'noStepFree':
        return t(`kinds.${f.kind}`, { ...common, count: Number(v.count) });
      case 'overlap':
      case 'ramadan':
        return t(`kinds.${f.kind}`, common);
    }
  };

  const ready = findings.length === 0;
  return (
    <section aria-labelledby="readiness" className="flex flex-col gap-3">
      <SectionHeading id="readiness" as="h2" title={t('title')} hint={t('hint')} />
      <div className="card flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <AppIcon name="confirmed" size="lg" state={ready ? 'completed' : 'attention'} />
          <p className="text-xl font-extrabold text-text">
            {ready ? t('ready') : t('count', { count: findings.length })}
          </p>
        </div>
        {ready ? <p className="text-text-muted">{t('readyBody')}</p> : null}
        {findings.length ? (
          <ul className="flex flex-col gap-2">
            {findings.map((f) => (
              <li
                key={f.key}
                className="flex flex-col gap-2 rounded-control bg-surface-sunken/70 p-3"
              >
                <p className="text-text">{text(f)}</p>
                <div className="flex flex-wrap gap-2">
                  {f.activityId ? (
                    <Button asChild variant="secondary">
                      <Link href={`/trips/${tripId}/activity/${f.activityId}`}>{t('open')}</Link>
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    disabled={dismiss.isPending}
                    onClick={() => dismiss.mutate({ tripId, key: f.key })}
                  >
                    <Check aria-hidden className="size-4" />
                    {t('fine')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {holidays && !holidays.enabled ? (
          <p className="text-sm text-text-muted">{t('noHolidays')}</p>
        ) : null}
      </div>
    </section>
  );
}
