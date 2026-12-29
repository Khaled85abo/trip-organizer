import Page from '@/app/[locale]/(app)/trips/[tripId]/allergy-card/page';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('allergy-card', ({ params }) => <Page params={params} />);
