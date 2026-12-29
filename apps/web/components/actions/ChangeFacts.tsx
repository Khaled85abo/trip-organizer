'use client';

import { Ban, Clock, MapPin, RotateCcw, type LucideIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import {
  changedParts,
  utcToZonedDate,
  type ChangePart,
  type StepFacts,
} from '@trip-organizer/shared';
import { cx } from '@/lib/cx';

/**
 * What a step was and what it is now (docs/plans/close-at-hand.md, section 2):
 * the old crossed out, the new in bold. Shown above *Slide to confirm*, to the
 * organizer before they save, and on the dashboard.
 */
export function ChangeFacts({
  was,
  now,
  timeZone,
  compact,
}: {
  was: StepFacts;
  now: StepFacts;
  timeZone: string;
  compact?: boolean;
}) {
  const t = useTranslations('actions.change');
  const format = useFormatter();
  const day = (f: StepFacts) => utcToZonedDate(new Date(f.startAt), timeZone);
  const sameDay = day(was) === day(now);

  const when = (f: StepFacts) => {
    const date = format.dateTime(new Date(f.startAt), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone,
    });
    if (f.allDay) return date;
    const time = (value: string) =>
      format.dateTime(new Date(value), { hour: 'numeric', minute: '2-digit', timeZone });
    const span =
      f.endAt && was.endAt !== now.endAt && sameDay
        ? `${time(f.startAt)}–${time(f.endAt)}`
        : time(f.startAt);
    return sameDay && !was.allDay && !now.allDay ? span : `${date}, ${span}`;
  };
  const place = (f: StepFacts) =>
    was.place === now.place ? [f.place, f.address].filter(Boolean).join(', ') : f.place;

  const lines: Record<
    ChangePart,
    { Icon: LucideIcon; label: string; of: (f: StepFacts) => string | undefined }
  > = {
    cancelled: {
      Icon: now.cancelled ? Ban : RotateCcw,
      label: now.cancelled ? t('cancelled') : t('backOn'),
      of: () => undefined,
    },
    time: { Icon: Clock, label: t('time'), of: when },
    from: { Icon: MapPin, label: t('from'), of: (f) => f.from },
    to: { Icon: MapPin, label: t('to'), of: (f) => f.to },
    place: { Icon: MapPin, label: t('place'), of: place },
  };

  return (
    <ul className={cx('flex flex-col', compact ? 'gap-1.5 text-sm' : 'gap-2.5')}>
      {changedParts(was, now).map((part) => {
        const { Icon, label, of } = lines[part];
        const [before, after] = [of(was), of(now)];
        return (
          <li key={part} className="flex items-start gap-2.5">
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
            {part === 'cancelled' ? (
              <span className="font-bold text-text">{label}</span>
            ) : (
              <span className="min-w-0">
                <span className="sr-only">{label}: </span>
                {before && before !== after ? (
                  <>
                    <span className="sr-only">{t('was')} </span>
                    <s className="text-text-muted">
                      <bdi>{before}</bdi>
                    </s>{' '}
                    <span className="sr-only">{t('now')} </span>
                  </>
                ) : null}
                <strong className="font-extrabold text-text">
                  <bdi>{after || t('noPlace')}</bdi>
                </strong>
                {before && before === after ? (
                  <span className="block text-sm text-text-muted">{t('moved')}</span>
                ) : null}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
