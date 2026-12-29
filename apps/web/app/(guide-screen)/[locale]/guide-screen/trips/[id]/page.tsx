import { TripsScreen } from '@/components/trip/TripsScreen';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('trips', () => <TripsScreen />);
