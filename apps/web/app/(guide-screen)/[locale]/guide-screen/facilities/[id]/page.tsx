import Page from '@/app/[locale]/(app)/trips/[tripId]/facilities/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('facilities', ({ params }) => <Page params={params} />);
