'use client';

import { AlarmClock, ChevronUp, ImageDown, Sunset } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { pickText, utcToZonedDate } from '@trip-organizer/shared';
import { useActionTitle } from '@/components/actions/ActionPanel';
import { Bubble } from '@/components/art/Bubble';
import { activityArt, activityTone, ModuleArt } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { buildBrief, stepsOfDay } from '@/lib/day/brief';
import { lockShotKey, planSignature } from '@/lib/day/lockScreen';
import { useDayData } from '@/lib/day/useDayData';
import { useTonightSky } from '@/lib/day/useTonightSky';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import type { Timeline } from '@/lib/parse/timeline';
import { usePackingTicks } from '@/lib/packing/ticks';
import { useLocal, writeLocal } from '@/lib/storage/local';
import { PackingItemLabel } from './PackingItemLabel';
import { TonightSky } from './TonightSky';

const dismissedKey = (tripId: string, kind: string, day: string) =>
  `to_daycard:${tripId}:${kind}:${day}`;

/**
 * The day's card on My Trip (docs/plans/day-companions.md, section 3): in the
 * morning, what to wear and what the day asks; in the evening, tomorrow in a
 * few lines, an alarm suggestion and what to have ready. Once a day per kind,
 * folded away with a tap, never a stream. When the day changed after its
 * picture was saved, one gentle line offers a new one.
 */
export function DayCard({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('dayCard');
  const locale = useLocale();
  const format = useFormatter();
  const reduced = useReducedMotionPreference();
  const actionTitle = useActionTitle();
  const { now, points, weatherAt, packing } = useDayData(timeline);
  const tz = timeline.trip.timeZone;
  const tripId = timeline.trip.id;
  const brief = useMemo(
    () => buildBrief(timeline, points, now, weatherAt, packing),
    [timeline, points, now, weatherAt, packing],
  );
  // "Have ready" lists only what is not ticked yet on the packing list.
  const { ticked } = usePackingTicks(timeline.me.userId, tripId);
  const ready = brief?.ready.filter((item) => !ticked.has(item.id)) ?? [];
  const key = brief ? dismissedKey(tripId, brief.kind, brief.day) : null;
  const hidden = useLocal(key) === '1';

  // "Today changed": a picture of today was saved and the plan is no longer the same.
  const today = utcToZonedDate(now, tz);
  const todaySteps = stepsOfDay(points, today);
  const saved = useLocal(lockShotKey(tripId, today));
  const changed =
    saved !== null &&
    saved !==
      planSignature(
        todaySteps.map((a) => ({
          id: a.id,
          startAt: a.startAt,
          title: pickText(a.title, locale),
          place: a.location?.name ?? null,
        })),
      );

  const fold = () => {
    if (key) writeLocal(key, '1');
  };

  const time = (iso: string | Date) =>
    format.dateTime(new Date(iso), { hour: 'numeric', minute: '2-digit', timeZone: tz });
  const titleOf = (id: string) => {
    const a = timeline.activities.find((x) => x.id === id);
    return a ? pickText(a.title, locale) : '';
  };

  const show = Boolean(brief && !hidden);
  const sky = useTonightSky(timeline, points);
  const skyInCard = show && brief?.kind === 'evening';
  return (
    <>
      {sky && !skyInCard ? <TonightSky sky={sky} timeZone={tz} /> : null}
      {changed && !show ? (
        <div className="glass flex items-center gap-3 rounded-pill py-1.5 ps-4 pe-1.5 text-sm shadow-card">
          <span className="flex-1 font-semibold text-text">{t('changed')}</span>
          <Button asChild>
            <Link href={`/trips/${tripId}/today?day=${today}`}>{t('saveNew')}</Link>
          </Button>
        </div>
      ) : null}
      <AnimatePresence initial={false}>
        {show && brief ? (
          <motion.section
            key={`${brief.kind}-${brief.day}`}
            aria-labelledby="day-card-title"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              reduced ? { opacity: 0 } : { opacity: 0, height: 0, scale: 0.96, marginBottom: 0 }
            }
            transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            className="glass flex flex-col gap-3 overflow-hidden rounded-card p-4 shadow-card sm:p-5"
          >
            <div className="flex items-start gap-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="text-xs font-bold uppercase tracking-wider text-text-muted">
                  {brief.kind === 'morning' ? t('morningEyebrow') : t('eveningEyebrow')}
                </p>
                <h2 id="day-card-title" className="text-xl font-extrabold text-text">
                  {format.dateTime(new Date(`${brief.day}T12:00:00Z`), {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    timeZone: 'UTC',
                  })}
                </h2>
              </div>
              <button
                type="button"
                onClick={fold}
                aria-label={t('fold')}
                className="grid size-11 shrink-0 place-items-center rounded-pill text-text-muted hover:bg-text/8"
              >
                <ChevronUp aria-hidden className="size-5" />
              </button>
            </div>

            {brief.kind === 'evening' ? (
              <ul className="flex flex-col gap-1.5">
                {/* Up to three steps all show; a longer day shows its first and last. */}
                {(brief.steps.length <= 3 ? brief.steps : [brief.steps[0], brief.steps.at(-1)])
                  .filter((a, i, list) => a && list.indexOf(a) === i)
                  .map((a) => (
                    <li key={a!.id} className="flex items-center gap-2.5">
                      <Bubble tone={activityTone(a!)} className="size-8 shrink-0">
                        <ModuleArt kind={activityArt(a!)} />
                      </Bubble>
                      <span className="shrink-0 whitespace-nowrap tabular-nums text-text-muted">
                        {a!.allDay ? t('allDay') : time(a!.startAt)}
                      </span>
                      <span className="truncate font-semibold text-text">
                        {pickText(a!.title, locale)}
                      </span>
                    </li>
                  ))}
                {brief.steps.length > 3 ? (
                  <li className="ps-[2.625rem] text-sm text-text-muted">
                    {t('moreSteps', { count: brief.steps.length - 2 })}
                  </li>
                ) : null}
              </ul>
            ) : null}

            {sky && skyInCard ? <TonightSky sky={sky} timeZone={tz} inCard /> : null}

            {brief.alarm ? (
              <p className="flex items-center gap-2 text-text">
                <AlarmClock aria-hidden className="size-5 shrink-0 text-primary" />
                {t('alarm', {
                  first: time(brief.steps.find((a) => !a.allDay)!.startAt),
                  alarm: time(brief.alarm),
                })}
              </p>
            ) : null}

            {brief.weather ? (
              <p className="text-text">
                {brief.weather.min.activityId === brief.weather.max.activityId
                  ? t('tempOne', {
                      temp: Math.round(brief.weather.min.tempC),
                      step: titleOf(brief.weather.min.activityId),
                    })
                  : t('temps', {
                      min: Math.round(brief.weather.min.tempC),
                      minStep: titleOf(brief.weather.min.activityId),
                      max: Math.round(brief.weather.max.tempC),
                      maxStep: titleOf(brief.weather.max.activityId),
                    })}{' '}
                {brief.weather.advice ? <strong>{t(`wear.${brief.weather.advice}`)}</strong> : null}{' '}
                {brief.weather.wet ? t('wet') : null}
              </p>
            ) : null}

            {brief.asks.length ? (
              <ul className="flex flex-col gap-1.5">
                {brief.asks.map(({ action, activity }) => (
                  <li key={action.id}>
                    <Link
                      href={`/trips/${tripId}/activity/${activity.id}`}
                      className="flex items-center gap-2 rounded-control bg-surface-sunken/70 px-3 py-2 text-sm font-semibold text-text"
                    >
                      {t('ask', {
                        what: actionTitle(action, activity),
                        when: time(action.deadline!),
                      })}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}

            {brief.sunset ? (
              <p className="flex items-center gap-2 text-sm text-text">
                <Sunset aria-hidden className="size-5 shrink-0 text-primary" />
                {t('sunset', {
                  time: time(brief.sunset.sunset),
                  step: titleOf(brief.sunset.activityId),
                })}
              </p>
            ) : null}

            {ready.length ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-sm font-bold text-text">{t('ready')}</p>
                <ul className="flex flex-wrap gap-1.5">
                  {ready.map((item) => (
                    <li key={item.id} className="rounded-pill bg-surface-sunken px-3 py-1 text-sm">
                      <PackingItemLabel item={item} />
                    </li>
                  ))}
                </ul>
                <Link
                  href={`/trips/${tripId}/packing`}
                  className="w-fit text-sm font-semibold text-primary underline"
                >
                  {t('packingLink')}
                </Link>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button asChild variant="secondary">
                <Link href={`/trips/${tripId}/today?day=${brief.day}`}>
                  <ImageDown aria-hidden className="size-4" />
                  {t('savePicture')}
                </Link>
              </Button>
              <Button variant="ghost" onClick={fold}>
                {t('gotIt')}
              </Button>
            </div>
          </motion.section>
        ) : null}
      </AnimatePresence>
    </>
  );
}
