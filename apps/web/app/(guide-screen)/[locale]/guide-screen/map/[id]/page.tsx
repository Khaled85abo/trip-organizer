import Page from '@/app/[locale]/(app)/trips/[tripId]/map/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('map', ({ params }) => <Page params={params} />);
