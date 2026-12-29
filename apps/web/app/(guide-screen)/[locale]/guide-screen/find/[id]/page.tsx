import Page from '@/app/[locale]/(app)/trips/[tripId]/find/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('find', ({ params }) => (
  <Page params={params} searchParams={Promise.resolve({})} />
));
