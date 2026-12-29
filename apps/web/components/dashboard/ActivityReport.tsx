'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { pickText, type ProfileSnapshot, type TranslatableText } from '@trip-organizer/shared';
import { AllergenChip } from '@/components/ui/AllergenChip';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';

interface Report {
  activity: {
    id: string;
    type: string;
    title: TranslatableText;
    startAt: string;
    location: { name?: string } | null;
    keptForLater: number | null;
  };
  trip: { title: TranslatableText; timeZone: string };
  rows: {
    memberId: string;
    guestNumber: number | null;
    name: string;
    attending: boolean;
    rsvp: string | null;
    dishes: (TranslatableText | null)[];
    alcohol: string | null;
    slot: string | null;
    note: string | null;
    consented: boolean;
    needs: ProfileSnapshot | null;
  }[];
}

/**
 * One activity's list for the day, made to print (docs/04-features.md#completion-dashboard-p2):
 * who comes, what they chose, and their consented needs. "Save as PDF" in the
 * print dialog gives the PDF export. Opening it is audit-logged.
 */
export function ActivityReport({ tripId, activityId }: { tripId: string; activityId: string }) {
  const t = useTranslations('report');
  const tp = useTranslations('profile');
  const tr = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const { sessionToken } = useParseSession();
  const { data, isPending, error } = useQuery({
    queryKey: ['report', activityId],
    queryFn: () => cloud<Report>('getActivityReport', { activityId }, sessionToken),
  });
  if (isPending) return <Skeleton className="h-96" />;
  // A failed refresh keeps what was loaded (offline, say): only nothing at all is an error.
  if (!data) return <EmptyState title={tr(errorKey(error) as 'errors.GENERIC')} />;
  const attending = data.rows.filter((r) => r.attending);

  return (
    <article className="flex flex-col gap-4">
      <div className="no-print flex flex-wrap justify-between gap-2">
        <Link
          href={`/trips/${tripId}/dashboard`}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-text-muted"
        >
          <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" />
          {t('back')}
        </Link>
        <Button onClick={() => window.print()}>
          <Printer aria-hidden className="size-4" />
          {t('print')}
        </Button>
      </div>
      <header>
        <p className="text-sm text-text-muted">{pickText(data.trip.title, locale)}</p>
        <h2 className="font-display text-3xl">{pickText(data.activity.title, locale)}</h2>
        <p>
          {format.dateTime(new Date(data.activity.startAt), {
            dateStyle: 'full',
            timeStyle: 'short',
            timeZone: data.trip.timeZone,
          })}
          {data.activity.location?.name ? ` · ${data.activity.location.name}` : ''}
        </p>
        <p className="mt-1 font-semibold">{t('attending', { count: attending.length })}</p>
        {data.activity.keptForLater ? (
          <p>{t('keptForLater', { count: data.activity.keptForLater })}</p>
        ) : null}
      </header>
      <Notice tone="info" className="no-print">
        {t('privacy')}
      </Notice>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-border-strong text-start">
              <th className="p-2 text-start">#</th>
              <th className="p-2 text-start">{t('name')}</th>
              <th className="p-2 text-start">{t('choice')}</th>
              <th className="p-2 text-start">{t('needs')}</th>
              <th className="p-2 text-start">{t('note')}</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr
                key={r.memberId}
                className={`border-b border-border align-top ${r.attending ? '' : 'opacity-50'}`}
              >
                <td className="p-2 tabular-nums">{r.guestNumber ?? ''}</td>
                <td className="p-2 font-medium">
                  {r.name}
                  {!r.attending ? <span className="block text-xs">{t('notAttending')}</span> : null}
                </td>
                <td className="p-2">
                  {[
                    ...r.dishes.map((d) => (d ? pickText(d, locale) : '')),
                    r.alcohol === 'no'
                      ? t('noAlcohol')
                      : r.alcohol === 'yes'
                        ? t('withAlcohol')
                        : '',
                    r.slot
                      ? format.dateTime(new Date(r.slot), {
                          hour: 'numeric',
                          minute: '2-digit',
                          timeZone: data.trip.timeZone,
                        })
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </td>
                <td className="p-2">
                  {r.needs ? (
                    <div className="flex flex-wrap gap-1">
                      {r.needs.dietType && r.needs.dietType !== 'none' ? (
                        <span className="font-medium">{tp(`dietTypes.${r.needs.dietType}`)}</span>
                      ) : null}
                      {r.needs.allergies?.map((a) => (
                        <AllergenChip
                          key={a.code}
                          code={a.code}
                          severity={a.severity}
                          className="min-h-6 px-2 text-xs"
                        />
                      ))}
                      {r.needs.intolerances?.map((i, n) =>
                        i.code ? (
                          <AllergenChip
                            key={n}
                            code={i.code}
                            severity={i.severity}
                            className="min-h-6 px-2 text-xs"
                          />
                        ) : (
                          <span key={n}>{i.label}</span>
                        ),
                      )}
                      {r.needs.allergies?.some((a) => a.adrenalinePen) ? (
                        <strong>{t('pen')}</strong>
                      ) : null}
                    </div>
                  ) : r.consented ? (
                    '—'
                  ) : (
                    <em>{t('notShared')}</em>
                  )}
                </td>
                <td className="p-2">{r.note ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
