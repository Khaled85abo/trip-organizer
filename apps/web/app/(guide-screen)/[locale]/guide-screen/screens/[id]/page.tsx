import Page from '@/app/[locale]/(app)/trips/[tripId]/screens/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('screens', ({ params }) => <Page params={params} />);
