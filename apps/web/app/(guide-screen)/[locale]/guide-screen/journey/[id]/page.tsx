import Page from '@/app/[locale]/(app)/trips/[tripId]/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('journey', ({ params }) => (
  <Page params={params} searchParams={Promise.resolve({})} />
));
