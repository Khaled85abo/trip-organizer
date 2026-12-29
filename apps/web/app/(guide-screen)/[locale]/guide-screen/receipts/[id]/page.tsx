import Page from '@/app/[locale]/(app)/trips/[tripId]/receipts/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('receipts', ({ params }) => <Page params={params} />);
