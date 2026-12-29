import { getTranslations, setRequestLocale } from 'next-intl/server';
import { HomeFrame } from '@/components/layout/HomeFrame';
import { NotificationSettingsScreen } from '@/components/notifications/NotificationSettingsScreen';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'notificationSettings' }))('title') };
}

/**
 * The member's notification settings (docs/plans/web-push.md, section 3.4):
 * this phone, email, what they hear about, quiet hours.
 */
export default async function NotificationSettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <HomeFrame>
      <NotificationSettingsScreen />
    </HomeFrame>
  );
}
