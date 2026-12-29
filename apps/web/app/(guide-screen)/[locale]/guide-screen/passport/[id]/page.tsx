import Page from '@/app/[locale]/(app)/trips/[tripId]/passport/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('passport', ({ params }) => <Page params={params} />);
