import Page from '@/app/[locale]/(app)/trips/[tripId]/today/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('today', ({ params }) => (
  <Page params={params} searchParams={Promise.resolve({})} />
));
