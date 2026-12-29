import Page from '@/app/[locale]/(app)/trips/[tripId]/see-as/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('see-as', ({ params }) => <Page params={params} />);
