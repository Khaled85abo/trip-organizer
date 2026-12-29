import { PlanScreen } from '@/components/plan/PlanScreen';
import { guideId } from '@/lib/guide/recording';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('plan', ({ planner }) => (
  <PlanScreen tripId={guideId('trip')} initialStyle={planner} />
));
