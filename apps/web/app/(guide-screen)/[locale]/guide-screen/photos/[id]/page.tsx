import Page from '@/app/[locale]/(app)/trips/[tripId]/photos/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('photos', ({ params }) => <Page params={params} />);
