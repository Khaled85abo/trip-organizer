'use client';

import { useNow, useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { bookDays, lineDayNow, questionOf } from '@trip-organizer/shared';
import { Notice } from '@/components/ui/Notice';
import { Link } from '@/i18n/navigation';
import { useOutbox } from '@/lib/offline/outbox';
import { useMyDayLines } from '@/lib/parse/prepared';
import type { TripInfo } from '@/lib/parse/timeline';
import { useLocal, writeLocal } from '@/lib/storage/local';
import { LineForm } from './LineForm';

/** Kept on this phone: no line today. */
export const lineDismissedKey = (tripId: string, day: string) => `to_line:${tripId}:${day}`;

/**
 * On My Trip from six in the evening until midnight: one question for the
 * trip book (docs/plans/well-prepared.md, section 7). Gone once it is
 * answered or put away, and never on the phone's lock screen. `otherwise` is
 * what the place shows then: one thing to write at a time.
 */
export function DayLineCard({ trip, otherwise }: { trip: TripInfo; otherwise?: ReactNode }) {
  const now = useNow({ updateInterval: 60_000 });
  const times = {
    startDate: new Date(trip.startDate),
    endDate: new Date(trip.endDate),
    timeZone: trip.timeZone,
  };
  const day = trip.status === 'archived' ? null : lineDayNow(times, now);
  const dismissed = useLocal(day ? lineDismissedKey(trip.id, day) : null) === '1';
  if (!day || dismissed) return otherwise;
  // A new day is a new question: nothing of yesterday's card stays.
  return (
    <Ask
      key={day}
      tripId={trip.id}
      day={day}
      index={bookDays(times).indexOf(day)}
      otherwise={otherwise}
    />
  );
}

function Ask({
  tripId,
  day,
  index,
  otherwise,
}: {
  tripId: string;
  day: string;
  index: number;
  otherwise: ReactNode;
}) {
  const t = useTranslations('book');
  const { data: lines } = useMyDayLines(tripId);
  const waiting = useOutbox(tripId).some(
    (e) => e.write.fn === 'saveDayLine' && e.write.target === day && e.status === 'pending',
  );
  const [done, setDone] = useState<'sent' | 'queued' | null>(null);
  if (done || waiting)
    return (
      <Notice tone="success">
        {t(waiting || done === 'queued' ? 'queued' : 'kept')}{' '}
        <Link href={`/trips/${tripId}/book`} className="font-bold underline">
          {t('open')}
        </Link>
      </Notice>
    );
  if (!lines) return null;
  if (lines.some((l) => l.day === day)) return otherwise;
  return (
    <section aria-label={t('title')} className="card bg-surface-raised/92 p-4 sm:p-5">
      <LineForm
        tripId={tripId}
        day={day}
        question={questionOf(index)}
        hint={t('cardHint')}
        onDone={(outcome) => outcome !== 'gone' && setDone(outcome)}
        onCancel={() => writeLocal(lineDismissedKey(tripId, day), '1')}
        cancelLabel={t('notToday')}
      />
    </section>
  );
}
