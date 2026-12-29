import Page from '@/app/[locale]/(app)/trips/[tripId]/partners/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('partners', ({ params }) => <Page params={params} />);
