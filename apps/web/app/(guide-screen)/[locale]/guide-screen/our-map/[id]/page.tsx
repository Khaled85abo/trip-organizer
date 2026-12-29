import Page from '@/app/[locale]/(app)/trips/[tripId]/our-map/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('our-map', ({ params }) => <Page params={params} />);
