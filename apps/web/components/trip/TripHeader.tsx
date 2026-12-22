import { getFormatter, getLocale } from 'next-intl/server';
import { pickText } from '@trip-organizer/shared';
import { AppMark } from '@/components/art/AppMark';
import { ChatButton } from '@/components/chat/ChatButton';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { Link } from '@/i18n/navigation';
import type { TripRecord } from '@/lib/parse/server';

/**
 * The trip's header, after design/: a small travel case, the trip's name and
 * where and when, written over the top of the trip's cover photo, with the
 * chat and the bell at its end. Nothing else competes with it: the emergency
 * card lives in the Settings sheet.
 */
export async function TripHeader({ trip }: { trip: TripRecord }) {
  const format = await getFormatter();
  const locale = await getLocale();
  const title = pickText(trip.title, locale);
  const dates = format.dateTimeRange(new Date(trip.startDate.iso), new Date(trip.endDate.iso), {
    day: 'numeric',
    month: 'short',
    timeZone: trip.timeZone,
  });
  return (
    <div className="flex items-center gap-3">
      <Link href={`/trips/${trip.objectId}`} className="shrink-0 rounded-control">
        <AppMark className="size-9 drop-shadow-sm sm:size-10" />
        <span className="sr-only">{title}</span>
      </Link>
      <div className="cover-legible min-w-0 flex-1">
        <h1 className="font-display text-xl font-extrabold leading-tight text-text sm:text-2xl">
          {title}
        </h1>
        <p className="truncate text-sm font-medium text-text-muted">
          {[trip.destination?.name, dates].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="flex shrink-0 items-center">
        <ChatButton tripId={trip.objectId} />
        <NotificationBell />
      </div>
    </div>
  );
}
