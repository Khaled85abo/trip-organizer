import type { VenueView } from '@trip-organizer/shared';
import { VenuePageView } from '@/components/venue-view/VenuePageView';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('venue', ({ locale, mode, props }) => (
  <VenuePageView
    locale={locale}
    token="guide"
    outcome={{ ok: true, view: props as VenueView }}
    mode={mode}
  />
));
