import { LiveScreenPage, liveScreenMetadata } from '@/components/guide/live/LiveScreenPage';
import { PackingScreen } from '@/components/packing/PackingList';

export const metadata = liveScreenMetadata;

/** The packing list, for *Pack for the trip* (docs/plans/guide-live-screens.md). */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return (
    <LiveScreenPage id="packing" locale={locale}>
      {({ tripId }) => <PackingScreen tripId={tripId} />}
    </LiveScreenPage>
  );
}
