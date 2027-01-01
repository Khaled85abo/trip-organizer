'use client';

import {
  Compass,
  FileText,
  HeartPulse,
  LocateFixed,
  MessageCircle,
  Phone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';
import { pickText, transportConfigSchema, utcToZonedDate } from '@trip-organizer/shared';
import { LiveStatusChip } from '@/components/activity/ActivityParts';
import { HelpSheet } from '@/components/help/Help';
import { Button } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { addDays } from '@/lib/day/brief';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';
import { simpleSteps, type SimpleStep } from '@/lib/simple/steps';
import { useSimpleView } from '@/lib/simple/useSimpleView';
import { useReadAloud } from '@/lib/speech/readAloud';
import { isolate, ltr, route, spokenText } from '@/lib/text/bidi';
import { buildPoints } from '@/lib/trip/points';
import { HomeCard } from '@/components/atHome/HomeCard';
import { MedicineCard } from './MedicineCard';
import { MoodCard } from './MoodCard';

const big =
  'flex min-h-16 w-full items-center gap-4 rounded-card bg-surface-raised px-5 py-3 text-start text-xl font-bold text-text ring-2 ring-inset ring-border-strong';

/**
 * My Trip in three blocks (docs/plans/quiet-helpers.md, section 6): now, next
 * and help, in large type on plain surfaces, with nothing that moves. The
 * same kept copy as the Journey, so it works without signal.
 */
export function SimpleView({ timeline, requested }: { timeline: Timeline; requested?: string }) {
  const t = useTranslations('simple');
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 30_000 });
  const [, setSimple] = useSimpleView();
  const [lost, setLost] = useState(false);
  const { available, reading, read, stop } = useReadAloud(locale);
  const { trip, me } = timeline;
  const tz = trip.timeZone;
  const steps = useMemo(
    () => simpleSteps(buildPoints(timeline, now), tz, now),
    [timeline, tz, now],
  );

  const today = utcToZonedDate(now, tz);
  const clock = (d: Date) =>
    format.dateTime(d, { hour: 'numeric', minute: '2-digit', timeZone: tz });
  const dayOf = (d: Date) => {
    const day = utcToZonedDate(d, tz);
    if (day === today) return null;
    if (day === addDays(today, 1)) return t('tomorrow');
    return format.dateTime(d, { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz });
  };
  const until = (a: TimelineActivity) =>
    a.allDay || !a.endAt
      ? null
      : t('until', {
          when: [dayOf(new Date(a.endAt)), clock(new Date(a.endAt))].filter(Boolean).join(', '),
        });
  const from = (s: SimpleStep) =>
    [dayOf(s.start), s.point.activity.allDay ? t('allDay') : clock(s.start)]
      .filter(Boolean)
      .join(', ');

  /** Where: the place, or for a journey from where to where. */
  const where = (a: TimelineActivity) => {
    const leg = a.type === 'transport' ? transportConfigSchema.safeParse(a.config) : null;
    const ends = leg?.success ? [leg.data.from?.name, leg.data.to?.name].filter(Boolean) : [];
    if (ends.length === 2) return route(ends, locale);
    return a.location?.name ? isolate(a.location.name) : null;
  };
  const block = (step: SimpleStep, lines: (string | null | undefined)[]) => ({
    activity: step.point.activity,
    title: pickText(step.point.activity.title, locale),
    lines: [...lines, where(step.point.activity)].filter((x): x is string => Boolean(x)),
  });
  const current = steps.now ? block(steps.now, [until(steps.now.point.activity)]) : null;
  const leave = steps.next?.leave;
  const next = steps.next
    ? block(steps.next, [
        from(steps.next),
        leave
          ? leave.at <= now
            ? t('leaveNow', { count: leave.minutes })
            : t('leaveAt', { time: clock(leave.at), count: leave.minutes })
          : null,
      ])
    : null;
  // A notification or a link asked for one step: it stands on top unless it is already here.
  const asked = timeline.activities.find(
    (a) => a.id === requested && a.id !== current?.activity.id && a.id !== next?.activity.id,
  );
  const spoken = [
    current ? `${t('now')}: ${current.title}.` : t('nothingNow'),
    ...(current?.lines ?? []),
    next ? `${t('next')}: ${next.title}.` : t('nothingNext'),
    ...(next?.lines ?? []),
  ].map(spokenText);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 text-lg">
      <MedicineCard timeline={timeline} />
      <HomeCard timeline={timeline} />
      <MoodCard tripId={trip.id} memberId={me.memberId} />
      {available ? (
        <button
          type="button"
          onClick={() => (reading ? stop() : read(spoken))}
          className={cx(big, 'justify-center')}
        >
          {reading ? (
            <VolumeX aria-hidden className="size-7 text-primary" />
          ) : (
            <Volume2 aria-hidden className="size-7 text-primary" />
          )}
          {reading ? t('stopReading') : t('read')}
        </button>
      ) : null}
      {asked ? (
        <Link href={`/trips/${trip.id}/activity/${asked.id}`} className={big}>
          <FileText aria-hidden className="size-7 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold text-text-muted">{t('opened')}</span>
            {pickText(asked.title, locale)}
          </span>
        </Link>
      ) : null}
      {/* On the way already: the quay it left is no longer a place to go to. */}
      <Block
        id="simple-now"
        heading={t('now')}
        step={current}
        way={current?.activity.type !== 'transport'}
        tripId={trip.id}
      >
        {t('nothingNow')}
      </Block>
      <Block id="simple-next" heading={t('next')} step={next} tripId={trip.id}>
        {t('nothingNext')}
      </Block>
      <section aria-labelledby="simple-help" className="flex flex-col gap-3">
        <h2 id="simple-help" className="px-1 text-2xl font-extrabold text-text">
          {t('help')}
        </h2>
        {trip.settings.contacts.map((c) => (
          <a key={c.phone} href={`tel:${c.phone.replace(/[^+0-9]/g, '')}`} className={big}>
            <Phone aria-hidden className="size-7 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              {t('call', { name: c.name })}
              <span className="block text-base font-semibold text-text-muted">{ltr(c.phone)}</span>
            </span>
          </a>
        ))}
        {!trip.settings.contacts.length && !me.isOrganizer ? (
          <Link href={`/trips/${trip.id}/chat/organizers`} className={big}>
            <MessageCircle aria-hidden className="size-7 shrink-0 text-primary" />
            {t('write')}
          </Link>
        ) : null}
        <button type="button" onClick={() => setLost(true)} className={big}>
          <LocateFixed aria-hidden className="size-7 shrink-0 text-primary" />
          {t('lost')}
        </button>
        <Link href={`/trips/${trip.id}/emergency`} className={big}>
          <HeartPulse aria-hidden className="size-7 shrink-0 text-primary" />
          {t('emergency')}
        </Link>
      </section>
      <Button variant="secondary" size="lg" onClick={() => setSimple(false)}>
        {t('showAll')}
      </Button>
      <HelpSheet tripId={trip.id} open={lost} onOpenChange={setLost} kind="lost" />
    </div>
  );
}

function Block({
  id,
  heading,
  step,
  way = true,
  tripId,
  children,
}: {
  id: string;
  heading: string;
  step: { activity: TimelineActivity; title: string; lines: string[] } | null;
  /** Whether to offer the compass to it. */
  way?: boolean;
  tripId: string;
  /** Said when there is no such step. */
  children: ReactNode;
}) {
  const t = useTranslations('simple');
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-card bg-surface-raised p-5 text-text ring-2 ring-inset ring-border-strong sm:p-6"
    >
      <h2 id={id} className="text-xl font-extrabold text-primary">
        {heading}
      </h2>
      {step ? (
        <>
          <div className="flex flex-col gap-1">
            <p className="text-3xl font-extrabold leading-tight">
              <bdi>{step.title}</bdi>
            </p>
            {step.lines.map((line) => (
              <p key={line} className="text-xl font-semibold leading-snug">
                {line}
              </p>
            ))}
          </div>
          <LiveStatusChip status={step.activity.liveStatus} />
          <div className="flex flex-col gap-2 sm:flex-row">
            {way && step.activity.location?.geo ? (
              <Button asChild size="lg" className="text-lg">
                <Link href={`/trips/${tripId}/find?step=${step.activity.id}`}>
                  <Compass aria-hidden className="size-6" />
                  {t('way')}
                </Link>
              </Button>
            ) : null}
            <Button asChild size="lg" variant="secondary" className="text-lg">
              <Link href={`/trips/${tripId}/activity/${step.activity.id}`}>{t('more')}</Link>
            </Button>
          </div>
        </>
      ) : (
        <p className="text-xl font-semibold">{children}</p>
      )}
    </section>
  );
}
