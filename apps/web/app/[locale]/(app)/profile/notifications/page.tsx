import { ArrowLeft } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { HomeFrame } from '@/components/layout/HomeFrame';
import { NotificationSettings } from '@/components/notifications/NotificationSettings';
import { Link } from '@/i18n/navigation';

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
  const t = await getTranslations('notificationSettings');
  return (
    <HomeFrame>
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <div>
          <Link
            href="/profile"
            className="mb-2 inline-flex min-h-11 items-center gap-2 text-sm text-text-muted"
          >
            <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" />
            {t('back')}
          </Link>
          <h1 className="font-display text-4xl">{t('title')}</h1>
          <p className="mt-2 text-text-muted">{t('intro')}</p>
        </div>
        <NotificationSettings />
      </div>
    </HomeFrame>
  );
}
