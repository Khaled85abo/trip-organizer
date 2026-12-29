import { GuideEmail } from '@/components/guide/live/GuideEmail';
import { liveScreen, liveScreenMetadata } from '@/components/guide/live/liveScreen';

export const metadata = liveScreenMetadata;

export default liveScreen('email', ({ locale }) => <GuideEmail locale={locale} />);
