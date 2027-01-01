import Page from '@/app/[locale]/(app)/trips/[tripId]/wishes/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('wishes', ({ params }) => <Page params={params} />);
