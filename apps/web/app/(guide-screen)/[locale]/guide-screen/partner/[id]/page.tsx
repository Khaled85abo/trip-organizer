import { PartnerPageView } from '@/components/partner-view/PartnerPageView';
import type { PartnerView } from '@/lib/partner/types';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('partner', ({ locale, mode, props }) => (
  <PartnerPageView
    locale={locale}
    token="guide"
    outcome={{ ok: true, view: props as PartnerView }}
    mode={mode}
  />
));
