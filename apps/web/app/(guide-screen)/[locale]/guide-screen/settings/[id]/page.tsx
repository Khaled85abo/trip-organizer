import Page from '@/app/[locale]/(app)/trips/[tripId]/settings/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('settings', ({ params }) => <Page params={params} />);
