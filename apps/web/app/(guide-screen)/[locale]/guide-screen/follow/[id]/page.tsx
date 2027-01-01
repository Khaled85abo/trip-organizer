import type { FollowView } from '@trip-organizer/shared';
import { Follow } from '@/components/atHome/Follow';
import { FollowShell } from '@/components/atHome/FollowShell';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('follow', ({ locale, mode, props }) => (
  <FollowShell
    path="/follow/guide"
    locale={locale}
    themeId={(props as FollowView).themeId}
    mode={mode}
  >
    <Follow token="guide" initial={props as FollowView} still />
  </FollowShell>
));
