import { setRequestLocale } from 'next-intl/server';
import { JourneyScreen } from '@/components/journey/JourneyView';
import { ArchivedNotice } from '@/components/memories/ArchivedNotice';

/** The member's main view of the trip: the Journey view (docs/04-features.md#journey-view-p2--p3). */
export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; tripId: string }>;
  searchParams: Promise<{ focus?: string }>;
}) {
  const { locale, tripId } = await params;
  const { focus } = await searchParams;
  setRequestLocale(locale);
  return (
    <>
      <div className="mb-3">
        <ArchivedNotice tripId={tripId} />
      </div>
      <JourneyScreen
        tripId={tripId}
        focus={focus && /^[A-Za-z0-9]{1,32}$/.test(focus) ? focus : undefined}
      />
    </>
  );
}
