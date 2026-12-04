import { Siren } from 'lucide-react';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { pickText } from '@trip-organizer/shared';
import { AppMark } from '@/components/art/AppMark';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import type { TripRecord } from '@/lib/parse/server';

/**
 * The trip's header, after design/: the travel case, the trip's name and
 * where and when, over the theme's scenery (or the cover photo, on frosted
 * glass). The emergency card is always one tap away.
 */
export async function TripHeader({ trip }: { trip: TripRecord }) {
  const t = await getTranslations('trip');
  const format = await getFormatter();
  const locale = await getLocale();
  const dates = format.dateTimeRange(new Date(trip.startDate.iso), new Date(trip.endDate.iso), {
    day: 'numeric',
    month: 'short',
    timeZone: trip.timeZone,
  });
  return (
    <>
      <div className="flex items-start gap-3">
        <div
          className={cx(
            'flex min-w-0 flex-1 items-center gap-3',
            trip.coverImage && 'glass -ms-1 rounded-[1.5rem] py-2 pe-4 ps-2',
          )}
        >
          <Link href={`/trips/${trip.objectId}`} className="relative shrink-0 rounded-control">
            <AppMark className="size-12 drop-shadow-md sm:size-14" />
            {trip.emoji ? (
              <span
                aria-hidden
                className="absolute -bottom-1 -end-1 grid size-6 place-items-center rounded-pill bg-surface-raised text-sm shadow-card"
              >
                {trip.emoji}
              </span>
            ) : null}
            <span className="sr-only">{pickText(trip.title, locale)}</span>
          </Link>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-extrabold leading-tight text-text sm:text-3xl">
              {pickText(trip.title, locale)}
            </h1>
            <p className="truncate text-sm font-medium text-text-muted sm:text-base">
              {[trip.destination?.name, dates].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href={`/trips/${trip.objectId}/emergency`}
            aria-label={t('emergency')}
            title={t('emergency')}
            className="inline-flex size-11 items-center justify-center gap-2 rounded-pill bg-allergen-severe text-sm font-bold text-on-allergen-severe shadow-card sm:w-auto sm:px-4"
          >
            <Siren aria-hidden className="size-5" />
            <span className="hidden sm:inline">{t('emergency')}</span>
          </Link>
          <NotificationBell />
        </div>
      </div>
      {/* Room for the scenery to show between the header and the screen. */}
      <div aria-hidden className="h-16 sm:h-36" />
    </>
  );
}
