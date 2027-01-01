import Page from '@/app/[locale]/(app)/trips/[tripId]/good-to-know/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('good-to-know', ({ params }) => <Page params={params} />);
