import Page from '@/app/[locale]/(app)/trips/[tripId]/footprint/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('footprint', ({ params }) => <Page params={params} />);
