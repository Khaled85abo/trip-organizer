import Page from '@/app/[locale]/(app)/trips/[tripId]/people/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('people', ({ params }) => <Page params={params} />);
