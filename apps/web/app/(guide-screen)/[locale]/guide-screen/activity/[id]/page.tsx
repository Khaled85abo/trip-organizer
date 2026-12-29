import Page from '@/app/[locale]/(app)/trips/[tripId]/activity/[activityId]/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('activity', ({ params }) => <Page params={params} />);
