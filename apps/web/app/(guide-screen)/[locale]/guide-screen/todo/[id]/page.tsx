import Page from '@/app/[locale]/(app)/trips/[tripId]/todo/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('todo', ({ params }) => <Page params={params} />);
