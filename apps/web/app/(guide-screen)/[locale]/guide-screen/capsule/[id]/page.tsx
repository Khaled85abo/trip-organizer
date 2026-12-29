import Page from '@/app/[locale]/(app)/trips/[tripId]/capsule/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('capsule', ({ params }) => <Page params={params} />);
