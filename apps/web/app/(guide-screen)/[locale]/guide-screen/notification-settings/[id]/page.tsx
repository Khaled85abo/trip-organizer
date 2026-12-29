import { NotificationSettingsScreen } from '@/components/notifications/NotificationSettingsScreen';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('notification-settings', () => <NotificationSettingsScreen />);
