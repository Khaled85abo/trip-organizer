import { InvitationView, type InvitationPreview } from '@/components/invite/InvitationView';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('invite', ({ locale, mode, props }) => (
  <InvitationView
    locale={locale}
    token="guide"
    preview={props as InvitationPreview}
    mode={mode}
    signedIn={false}
  />
));
