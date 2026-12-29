'use client';

import { MessageCircle } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { moods, utcToZonedDate } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { SectionHeading } from '@/components/ui/PageHero';
import { Link } from '@/i18n/navigation';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { moodReportKey, useMoodReport } from '@/lib/parse/quietHelpers';
import type { TripInfo } from '@/lib/parse/timeline';
import { MoodFace } from './MoodFace';

/**
 * Asking the group how it is holding up, from the dashboard
 * (docs/plans/quiet-helpers.md, section 2): on the trip's own days, once a
 * day. Numbers from three answers up, and who would like to talk.
 */
export function MoodSection({ trip }: { trip: TripInfo }) {
  const t = useTranslations('mood');
  const te = useTranslations();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const day = (at: Date) => utcToZonedDate(at, trip.timeZone);
  const today = day(now);
  const onTrip =
    !['draft', 'archived'].includes(trip.status) &&
    day(new Date(trip.startDate)) <= today &&
    today <= day(new Date(trip.endDate));
  const { data } = useMoodReport(trip.id, onTrip);
  const ask = useCloud<{ tripId: string }>('askMood', [moodReportKey(trip.id)]);
  if (!onTrip || data === undefined) return null;

  return (
    <section aria-labelledby="mood" className="flex flex-col gap-3">
      <SectionHeading id="mood" as="h2" title={t('dashboardTitle')} hint={t('dashboardHint')} />
      <div className="card flex flex-col gap-4 p-4 sm:p-5">
        {data ? (
          <>
            <p className="text-sm text-text-muted">
              {t('answered', { count: data.answered })}
              {data.open
                ? ` · ${t('openUntil', {
                    time: format.dateTime(new Date(data.closesAt), {
                      hour: 'numeric',
                      minute: '2-digit',
                      timeZone: trip.timeZone,
                    }),
                  })}`
                : null}
            </p>
            {data.counts ? (
              <ul className="grid grid-cols-3 gap-2">
                {moods.map((m) => (
                  <li
                    key={m}
                    className="flex flex-col items-center gap-1 rounded-control bg-surface-sunken/70 px-2 py-3 text-sm font-semibold"
                  >
                    <MoodFace mood={m} className="size-10" />
                    <span className="text-xl font-extrabold tabular-nums">{data.counts![m]}</span>
                    {t(m)}
                  </li>
                ))}
              </ul>
            ) : data.open ? (
              <p>{t('tooFew')}</p>
            ) : null}
            {data.talk.length ? (
              <div className="flex flex-col gap-2">
                <h3 className="font-bold text-text">{t('talkTitle')}</h3>
                <ul className="flex flex-wrap gap-2">
                  {data.talk.map((m) => (
                    <li key={m.memberId}>
                      <Button asChild variant="secondary">
                        <Link href={`/trips/${trip.id}/chat/organizers/${m.memberId}`}>
                          <MessageCircle aria-hidden className="size-4" />
                          {t('writeTo', { name: m.name })}
                        </Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        ) : null}
        {data?.today ? null : (
          <Button
            variant="secondary"
            className="w-fit"
            disabled={ask.isPending}
            onClick={() => ask.mutate({ tripId: trip.id })}
          >
            {t('ask')}
          </Button>
        )}
        {ask.isError ? (
          <Notice tone="danger">{te(errorKey(ask.error) as 'errors.GENERIC')}</Notice>
        ) : null}
      </div>
    </section>
  );
}
