import Page from '@/app/[locale]/(app)/trips/[tripId]/tags/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('tags', ({ params }) => <Page params={params} />);
