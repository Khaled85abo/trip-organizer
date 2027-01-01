import Page from '@/app/[locale]/(app)/trips/[tripId]/at-home/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('at-home', ({ params }) => <Page params={params} />);
