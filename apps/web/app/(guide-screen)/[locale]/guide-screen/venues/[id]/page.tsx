import Page from '@/app/[locale]/(app)/trips/[tripId]/venues/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('venues', ({ params }) => <Page params={params} />);
