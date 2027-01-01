import Page from '@/app/[locale]/(app)/trips/[tripId]/soundtrack/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('soundtrack', ({ params }) => <Page params={params} />);
