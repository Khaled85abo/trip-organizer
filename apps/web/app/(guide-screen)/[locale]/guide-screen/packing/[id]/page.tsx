import Page from '@/app/[locale]/(app)/trips/[tripId]/packing/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('packing', ({ params }) => <Page params={params} />);
