'use client';

import { ChevronLeft, ChevronRight, Compass } from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { countryOfTimeZone, utcToZonedDate, zonedDateTimeToUtc } from '@trip-organizer/shared';
import { askForCompass, CompassArrow, useHeading } from '@/components/find/compass';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, Select, Switch } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { cx } from '@/lib/cx';
import { bearingDeg, relativeAngle } from '@/lib/find/bearing';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { methodFor, methodRegions, prayerMethods, type PrayerMethod } from '@/lib/prayer/settings';
import {
  KAABA,
  nextDay,
  nextPrayer,
  placeOf,
  prayerDay,
  prayers,
  tripDays,
  type PrayerPlace,
} from '@/lib/prayer/times';
import { usePrayerSettings } from '@/lib/prayer/usePrayer';
import { buildPoints } from '@/lib/trip/points';

/**
 * Prayer times (docs/plans/shared-moments.md, section 4): worked out on the
 * phone for where the plan says the member is, without a request, so nobody
 * learns that they looked. Works without signal.
 */
export function PrayerTimesScreen({ tripId }: { tripId: string }) {
  const t = useTranslations('prayer');
  const { data, isPending } = useTimeline(tripId);
  if (isPending) return <Skeleton className="h-96 rounded-card" />;
  if (!data) return <EmptyState title={t('loadError')} />;
  return <PrayerView timeline={data} />;
}

function PrayerView({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('prayer');
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const { settings, change } = usePrayerSettings(timeline);
  const [refused, setRefused] = useState(false);
  const { trip } = timeline;
  const tz = trip.timeZone;
  const days = useMemo(() => tripDays(trip), [trip]);
  const today = utcToZonedDate(now, tz);
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? (days.includes(today) ? today : days[0]!);
  const at = days.indexOf(day);

  const usual = methodFor(countryOfTimeZone(tz));
  const method = settings.method ?? usual;
  const regions = useMemo(() => new Intl.DisplayNames([locale], { type: 'region' }), [locale]);
  const methodName = (m: PrayerMethod) =>
    m === 'mwl' ? t('mwl') : (regions.of(methodRegions[m]) ?? m);

  const points = useMemo(() => buildPoints(timeline), [timeline]);
  const place = placeOf(
    // The day's own steps first; on a day without any, where the trip was before it.
    points.filter((p) => p.day <= day),
    day === today ? now : zonedDateTimeToUtc(day, '12:00', tz),
    trip.destinationGeo && { geo: trip.destinationGeo, name: trip.destination },
  );
  const save = (part: Parameters<typeof change>[0]) => setRefused(!change(part));

  const rule = { method, lateAsr: settings.lateAsr };
  const shown = place ? prayerDay(day, place.geo, rule) : null;
  const next =
    shown && day === today
      ? nextPrayer(shown, prayerDay(nextDay(day), place!.geo, rule), now)
      : null;
  const time = (when: Date) =>
    format.dateTime(when, { hour: 'numeric', minute: '2-digit', timeZone: tz });

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <PageHero art="calendar" title={t('title')} tagline={t('tagline')} />
      {shown && place ? (
        <section aria-labelledby="prayer-day" className="card flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <IconButton
              label={t('previousDay')}
              icon={<ChevronLeft aria-hidden className="size-5 rtl:-scale-x-100" />}
              disabled={at <= 0}
              onClick={() => setPicked(days[at - 1]!)}
            />
            <div className="text-center" aria-live="polite">
              <h3 id="prayer-day" className="text-lg font-extrabold text-text">
                {format.dateTime(new Date(`${day}T12:00:00Z`), {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  timeZone: 'UTC',
                })}
              </h3>
              {place.name ? (
                <p className="text-sm text-text-muted">
                  <bdi>{place.name}</bdi>
                </p>
              ) : null}
            </div>
            <IconButton
              label={t('nextDay')}
              icon={<ChevronRight aria-hidden className="size-5 rtl:-scale-x-100" />}
              disabled={at >= days.length - 1}
              onClick={() => setPicked(days[at + 1]!)}
            />
          </div>
          <dl className="flex flex-col divide-y divide-border/60">
            {prayers.map((prayer) => {
              const isNext = next?.prayer === prayer && next.at === shown.times[prayer];
              return (
                <div
                  key={prayer}
                  aria-current={isNext ? 'true' : undefined}
                  className={cx(
                    'flex items-baseline justify-between gap-3 px-3 py-2.5',
                    isNext && 'rounded-control bg-primary-soft text-on-primary-soft',
                    prayer === 'sunrise' && 'text-text-muted',
                  )}
                >
                  <dt className={cx(prayer !== 'sunrise' && 'font-bold')}>
                    {t(`names.${prayer}`)}
                    {settings.fasting && prayer === 'fajr' ? (
                      <span className="font-normal"> · {t('suhoorEnds')}</span>
                    ) : null}
                    {settings.fasting && prayer === 'maghrib' ? (
                      <span className="font-normal"> · {t('iftar')}</span>
                    ) : null}
                  </dt>
                  <dd className="text-lg font-extrabold tabular-nums">
                    {time(shown.times[prayer])}
                    {isNext ? <span className="sr-only"> ({t('next')})</span> : null}
                  </dd>
                </div>
              );
            })}
          </dl>
          {shown.lightNight ? <p className="text-sm text-text-muted">{t('lightNight')}</p> : null}
        </section>
      ) : (
        <Notice>{t('noPlace')}</Notice>
      )}

      <section aria-labelledby="prayer-choices" className="flex flex-col gap-3">
        <SectionHeading id="prayer-choices" title={t('choices')} hint={t('private')} />
        <div className="card flex flex-col gap-4 p-4 sm:p-5">
          <Switch
            label={t('show')}
            description={t('showHint')}
            checked={settings.shown}
            onChange={(on) => save({ shown: on })}
          />
          <Switch
            label={t('fasting')}
            description={t('fastingHint')}
            checked={settings.fasting}
            onChange={(on) => save({ fasting: on })}
          />
          <Field label={t('method')} hint={t('methodHint')}>
            <Select
              value={settings.method ?? ''}
              onChange={(e) =>
                save({ method: prayerMethods.find((m) => m === e.target.value) ?? null })
              }
            >
              <option value="">{t('usual', { method: methodName(usual) })}</option>
              {prayerMethods.map((m) => (
                <option key={m} value={m}>
                  {methodName(m)}
                </option>
              ))}
            </Select>
          </Field>
          <Switch
            label={t('lateAsr')}
            description={t('lateAsrHint')}
            checked={settings.lateAsr}
            onChange={(on) => save({ lateAsr: on })}
          />
          {refused ? <Notice tone="warning">{t('notKept')}</Notice> : null}
        </div>
      </section>

      {place ? <Qibla place={place} /> : null}
    </div>
  );
}

/** The way to Mecca from the day's place, with the phone's own compass. */
function Qibla({ place }: { place: PrayerPlace }) {
  const t = useTranslations('prayer');
  const reduced = useReducedMotionPreference();
  const [compass, setCompass] = useState<'off' | 'on' | 'denied'>('off');
  const heading = useHeading(compass === 'on');
  const bearing = bearingDeg(place.geo, KAABA);
  return (
    <section aria-labelledby="qibla" className="flex flex-col gap-3">
      <SectionHeading id="qibla" title={t('qibla')} />
      <div className="card flex flex-col items-center gap-4 p-5 text-center">
        <div className="relative grid size-56 place-items-center rounded-full bg-surface-sunken/60 ring-1 ring-border">
          <div
            aria-hidden
            className="absolute inset-3 rounded-full border-2 border-dashed border-border"
          />
          {heading === null ? (
            <Compass aria-hidden className="size-16 text-text-muted" />
          ) : (
            <CompassArrow angle={relativeAngle(bearing, heading)} reduced={reduced} />
          )}
        </div>
        <p className="font-bold text-text">{t('degrees', { degrees: Math.round(bearing) })}</p>
        {compass === 'denied' ? (
          <Notice tone="warning">{t('compassDenied')}</Notice>
        ) : compass === 'on' ? (
          <p className="max-w-xs text-sm text-text-muted">
            {heading === null ? t('noCompass') : t('holdFlat')}
          </p>
        ) : (
          <Button
            variant="secondary"
            onClick={() => void askForCompass().then((ok) => setCompass(ok ? 'on' : 'denied'))}
          >
            <Compass aria-hidden className="size-4" />
            {t('startCompass')}
          </Button>
        )}
      </div>
    </section>
  );
}
