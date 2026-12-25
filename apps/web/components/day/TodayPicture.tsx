'use client';

import { ImageDown } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { localeDirection, pickText, utcToZonedDate } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { PageHero } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { stepsOfDay } from '@/lib/day/brief';
import {
  drawLockScreen,
  lockScreenSize,
  lockShotKey,
  planSignature,
  savePicture,
  type LockScreenData,
} from '@/lib/day/lockScreen';
import { useDayData } from '@/lib/day/useDayData';
import { cx } from '@/lib/cx';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { writeLocal } from '@/lib/storage/local';
import { ltr } from '@/lib/text/bidi';

/**
 * Today as a picture for the lock screen (docs/plans/day-companions.md,
 * section 3), previewed at the phone's own proportions and saved through the
 * share sheet. Any day of the trip can be picked; it opens on the one asked
 * for, else today, else the next day with steps.
 */
export function TodayPictureScreen({ tripId, day }: { tripId: string; day?: string }) {
  const t = useTranslations('todayPicture');
  const { data, isPending } = useTimeline(tripId);
  if (isPending) return <Skeleton className="h-96 rounded-card" />;
  if (!data) return <EmptyState title={t('empty')} />;
  return <TodayPicture timeline={data} requested={day} />;
}

/**
 * A colour the picture can stand on: the page's background when it is opaque,
 * else white or near-black, whichever the text reads on.
 */
function opaque(background: string, text: string): string {
  if (/^#([0-9a-f]{6})$/i.test(background) || /^rgb\(/i.test(background)) return background;
  const hex = /^#([0-9a-f]{6})/i.exec(text)?.[1];
  const light = hex
    ? parseInt(hex.slice(0, 2), 16) +
        parseInt(hex.slice(2, 4), 16) +
        parseInt(hex.slice(4, 6), 16) >
      382
    : false;
  return light ? '#121418' : '#ffffff';
}

function TodayPicture({ timeline, requested }: { timeline: Timeline; requested?: string }) {
  const t = useTranslations('todayPicture');
  const locale = useLocale();
  const format = useFormatter();
  const { now, points } = useDayData(timeline);
  const tz = timeline.trip.timeZone;
  const today = utcToZonedDate(now, tz);
  const days = useMemo(
    () => [...new Set(points.filter((p) => p.joined).map((p) => p.day))].filter((d) => d >= today),
    [points, today],
  );
  const [day, setDay] = useState(() =>
    requested && days.includes(requested) ? requested : (days[0] ?? today),
  );
  const steps = stepsOfDay(points, day);
  // Redraw when the day's plan changes, not on every render.
  const plan = planSignature(
    steps.map((a) => ({
      id: a.id,
      startAt: a.startAt,
      title: pickText(a.title, locale),
      place: a.location?.name ?? null,
    })),
  );
  const canvas = useRef<HTMLCanvasElement>(null);
  const themed = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<string | null>(null);

  const time = (iso: string) =>
    format.dateTime(new Date(iso), { hour: 'numeric', minute: '2-digit', timeZone: tz });
  const contact = timeline.trip.settings.contacts[0];

  useEffect(() => {
    const el = canvas.current;
    const scope = themed.current;
    if (!el || !scope) return;
    const size = lockScreenSize(window.screen, window.devicePixelRatio);
    el.width = size.width;
    el.height = size.height;
    const css = getComputedStyle(scope);
    const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const data: LockScreenData = {
      trip: pickText(timeline.trip.title, locale),
      day: format.dateTime(new Date(`${day}T12:00:00Z`), {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      }),
      rows: steps.map((a) => ({
        time: a.allDay ? t('allDay') : time(a.startAt),
        title: pickText(a.title, locale),
        place: a.location?.name ?? null,
      })),
      more: (count) => t('more', { count }),
      contact: contact
        ? t('contact', { name: contact.name, phone: ltr(contact.phone) })
        : t('emergency', { number: ltr(timeline.trip.settings.emergency.number) }),
      dir: localeDirection(locale),
      colors: {
        base: opaque(v('--color-background', ''), v('--color-text', '#1d1d1f')),
        primary: v('--color-primary', '#e8743b'),
        onPrimary: v('--color-on-primary', '#1d1d1f'),
        soft: v('--color-primary-soft', '#fde7d9'),
        surface: v('--color-surface', '#fffaf5'),
        text: v('--color-text', '#1d1d1f'),
        muted: v('--color-text-muted', '#5f5f66'),
      },
      font: css.fontFamily || 'system-ui, sans-serif',
    };
    // Fonts first, so the picture never draws in a fallback font.
    void document.fonts.ready.then(() => drawLockScreen(el, data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, plan, locale]);

  const save = () => {
    const el = canvas.current;
    if (!el) return;
    el.toBlob(async (blob) => {
      if (!blob) return;
      const result = await savePicture(
        blob,
        `trip-${day}.png`,
        pickText(timeline.trip.title, locale),
      );
      if (result === 'cancelled') return;
      writeLocal(lockShotKey(timeline.trip.id, day), plan);
      setStatus(result === 'shared' ? t('shared') : t('downloaded'));
    }, 'image/png');
  };

  return (
    <div ref={themed} className="mx-auto flex max-w-xl flex-col gap-5">
      <PageHero art="calendar" title={t('title')} tagline={t('tagline')} />
      {days.length > 1 ? (
        <div role="group" aria-label={t('dayLabel')} className="flex flex-wrap gap-2">
          {days.slice(0, 14).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={d === day}
              onClick={() => setDay(d)}
              className={cx(
                'min-h-11 rounded-pill px-4 text-sm font-semibold ring-1 ring-inset',
                d === day
                  ? 'bg-primary text-on-primary ring-primary'
                  : 'glass text-text ring-border',
              )}
            >
              {d === today
                ? t('today')
                : format.dateTime(new Date(`${d}T12:00:00Z`), {
                    weekday: 'short',
                    day: 'numeric',
                    timeZone: 'UTC',
                  })}
            </button>
          ))}
        </div>
      ) : null}
      {steps.length ? (
        <>
          <canvas
            ref={canvas}
            role="img"
            aria-label={t('previewLabel')}
            className="mx-auto w-full max-w-[18rem] rounded-[2rem] shadow-raised ring-1 ring-border"
          />
          <Button onClick={save} className="mx-auto">
            <ImageDown aria-hidden className="size-4" />
            {t('save')}
          </Button>
          {status ? <Notice tone="success">{status}</Notice> : null}
          <p className="text-center text-sm text-text-muted">{t('howTo')}</p>
        </>
      ) : (
        <EmptyState title={t('noSteps')} />
      )}
    </div>
  );
}
