import Page from '@/app/[locale]/(app)/trips/[tripId]/safety/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('safety', ({ params }) => <Page params={params} />);
