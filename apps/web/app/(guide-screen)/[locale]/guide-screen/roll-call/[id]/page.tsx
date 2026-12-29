import Page from '@/app/[locale]/(app)/trips/[tripId]/roll-call/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('roll-call', ({ params }) => <Page params={params} />);
