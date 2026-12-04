import { ArrowLeft, CalendarDays, MapPin, Siren } from 'lucide-react';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { pickText } from '@trip-organizer/shared';
import { Link } from '@/i18n/navigation';
import type { TripRecord } from '@/lib/parse/server';
import { TripCover } from './TripCover';

/** The trip's compact, themed header with the emergency card always one tap away. */
export async function TripHeader({ trip }: { trip: TripRecord }) {
  const t = await getTranslations('trip');
  const format = await getFormatter();
  const locale = await getLocale();
  return (
    <div className="rounded-card shadow-raised">
      {trip.coverImage ? <TripCover tripId={trip.objectId} alt={t('coverAlt')} /> : null}
      <header
        className={
          trip.coverImage
            ? 'rounded-b-card bg-hero px-4 pb-4 pt-2 text-on-hero sm:px-5 sm:pb-5 sm:pt-3'
            : 'rounded-card bg-hero px-4 pb-4 pt-2 text-on-hero sm:px-5 sm:pb-5 sm:pt-3'
        }
      >
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/trips"
            className="inline-flex min-h-11 items-center gap-2 text-sm opacity-90 hover:opacity-100"
          >
            <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" />
            {t('back')}
          </Link>
          <Link
            href={`/trips/${trip.objectId}/emergency`}
            className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-allergen-severe px-3 text-sm font-semibold text-on-allergen-severe sm:px-4"
          >
            <Siren aria-hidden className="size-4" />
            {t('emergency')}
          </Link>
        </div>
        <h1 className="mt-1 font-display text-2xl leading-tight sm:mt-3 sm:text-4xl">
          {trip.emoji ? <span aria-hidden>{trip.emoji} </span> : null}
          {pickText(trip.title, locale)}
        </h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm opacity-90">
          <span className="inline-flex items-center gap-2">
            <CalendarDays aria-hidden className="size-4" />
            {format.dateTimeRange(new Date(trip.startDate.iso), new Date(trip.endDate.iso), {
              dateStyle: 'long',
              timeZone: trip.timeZone,
            })}
          </span>
          {trip.destination?.name ? (
            <span className="inline-flex items-center gap-2">
              <MapPin aria-hidden className="size-4" />
              {trip.destination.name}
            </span>
          ) : null}
        </p>
      </header>
    </div>
  );
}
