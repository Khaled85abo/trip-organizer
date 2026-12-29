import Page from '@/app/[locale]/(app)/trips/[tripId]/welcome/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('welcome', ({ params }) => (
  <Page params={params} searchParams={Promise.resolve({ again: '1' })} />
));
