import Page from '@/app/[locale]/(app)/trips/[tripId]/emergency/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('emergency', ({ params }) => <Page params={params} />);
