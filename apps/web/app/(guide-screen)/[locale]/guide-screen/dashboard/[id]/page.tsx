import Page from '@/app/[locale]/(app)/trips/[tripId]/dashboard/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('dashboard', ({ params }) => <Page params={params} />);
