'use client';

import { ArrowLeft, Download } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import {
  fileNameOf,
  FOOTPRINT_SOURCE,
  footprintTotal,
  pickText,
  toCsv,
  type FootprintWay,
} from '@trip-organizer/shared';
import { moduleArtKind, type ArtKind } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { PageHero } from '@/components/ui/PageHero';
import { RowArt } from '@/components/ui/RowCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { downloadText } from '@/lib/download';
import { errorKey } from '@/lib/parse/cloud';
import { useFootprint } from '@/lib/parse/prepared';
import { useTimeline } from '@/lib/parse/timeline';
import { route } from '@/lib/text/bidi';

const wayArt = ({ way, mode }: FootprintWay): ArtKind =>
  mode ? moduleArtKind('transport', { mode }) : way === 'rideshare' ? 'car' : 'ticket';

/**
 * What the trip's travelling gives off, for organizers who report it
 * (docs/plans/well-prepared.md, section 2): the total, each leg by the ways
 * members chose, and a file for the company. Numbers only, no names.
 */
export function Footprint({ tripId }: { tripId: string }) {
  const t = useTranslations('footprint');
  const tw = useTranslations('travel.ways');
  const tm = useTranslations('transportModes');
  const te = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const { data: timeline } = useTimeline(tripId);
  const { data, error } = useFootprint(tripId, Boolean(timeline?.me.isOrganizer));
  if (timeline && !timeline.me.isOrganizer) return <EmptyState title={t('organizersOnly')} />;
  if (error && !data) return <EmptyState title={te(errorKey(error) as 'errors.GENERIC')} />;
  if (!data || !timeline) return <Skeleton className="h-96 rounded-card" />;

  const { kg, without } = footprintTotal(data.legs);
  // Nothing to add up yet: "0 kg" would read as an answer.
  const known = data.legs.some((leg) => leg.ways.some((w) => w.kg !== null));
  // Tonnes once there is one; small numbers keep a decimal.
  const amount = (n: number) =>
    n >= 1000
      ? t('tonnes', { n: format.number(n / 1000, { maximumFractionDigits: 1 }) })
      : t('kilograms', { n: format.number(n, { maximumFractionDigits: n < 10 ? 1 : 0 }) });
  const km = (meters: number) =>
    t('distance', {
      n: format.number(meters / 1000, { maximumFractionDigits: meters < 10_000 ? 1 : 0 }),
    });
  const day = (iso: string) =>
    format.dateTime(new Date(iso), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: timeline.trip.timeZone,
    });
  const wayName = ({ way, mode }: FootprintWay) =>
    mode && way !== 'rideshare' ? `${tw(way)} (${tm(mode)})` : tw(way);

  const save = () => {
    const rows = data.legs.flatMap((leg) =>
      leg.ways.map((w) => [
        leg.startAt.slice(0, 10),
        pickText(leg.title, locale),
        leg.from ?? '',
        leg.to ?? '',
        leg.meters === null ? '' : (leg.meters / 1000).toFixed(1),
        wayName(w),
        w.people,
        w.kg === null ? '' : w.kg.toFixed(1),
      ]),
    );
    const names = ['date', 'leg', 'from', 'to', 'km', 'way', 'people', 'kg'] as const;
    downloadText(
      `${fileNameOf(pickText(timeline.trip.title, locale), 'trip')}-CO2e.csv`,
      toCsv([
        names.map((n) => t(`csv.${n}`)),
        ...rows,
        [t('csv.total'), '', '', '', '', '', data.people, kg.toFixed(1)],
        [t('source', { year: FOOTPRINT_SOURCE.year }), FOOTPRINT_SOURCE.url],
      ]),
      'text/csv',
    );
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <Link
        href={`/trips/${tripId}/dashboard`}
        className="inline-flex min-h-11 items-center gap-2 self-start text-sm text-text-muted"
      >
        <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" />
        {t('back')}
      </Link>
      <PageHero art="walk" title={t('title')} tagline={t('tagline')} />
      {data.legs.length === 0 ? (
        <EmptyState title={t('empty')} body={t('emptyBody')} />
      ) : (
        <>
          {known ? (
            <section className="card flex flex-wrap items-end justify-between gap-4 p-5">
              <div>
                <p className="text-4xl font-extrabold tabular-nums text-text">{amount(kg)}</p>
                <p className="text-text-muted">
                  {t('each', {
                    amount: amount(kg / Math.max(1, data.people)),
                    people: data.people,
                  })}
                </p>
              </div>
              <Button variant="secondary" onClick={save}>
                <Download aria-hidden className="size-4" />
                {t('save')}
              </Button>
            </section>
          ) : null}
          {without ? <Notice>{t('without', { count: without })}</Notice> : null}
          <ul className="flex flex-col gap-3">
            {data.legs.map((leg) => (
              <li key={leg.activityId} className="card flex flex-col gap-3 p-4 sm:p-5">
                <div>
                  <h3 className="text-lg font-extrabold text-text">
                    {pickText(leg.title, locale)}
                  </h3>
                  <p className="text-sm text-text-muted">
                    {[
                      day(leg.startAt),
                      leg.from && leg.to ? route([leg.from, leg.to], locale) : null,
                      leg.meters === null ? null : km(leg.meters),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <ul className="flex flex-col gap-2">
                  {leg.ways.map((w) => (
                    <li key={w.way} className="flex items-center gap-3">
                      <RowArt art={wayArt(w)} className="size-10" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-text">{wayName(w)}</span>
                        <span className="block text-sm text-text-muted">
                          {t('people', { count: w.people })}
                          {w.cars ? ` · ${t('cars', { count: w.cars })}` : ''}
                        </span>
                      </span>
                      <span className="text-end font-bold tabular-nums text-text">
                        {w.kg === null ? (
                          <span className="font-normal text-text-muted">{t('none')}</span>
                        ) : (
                          amount(w.kg)
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                {leg.undecided ? (
                  <p className="text-sm text-text-muted">
                    {t('undecided', { count: leg.undecided })}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="px-1 text-sm text-text-muted">
        {t('about')}{' '}
        <a href={FOOTPRINT_SOURCE.url} target="_blank" rel="noreferrer" className="underline">
          {t('source', { year: FOOTPRINT_SOURCE.year })}
        </a>
      </p>
    </div>
  );
}
