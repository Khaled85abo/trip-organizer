import { NewTripScreen } from '@/components/wizard/NewTripScreen';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('new-trip', () => <NewTripScreen />);
