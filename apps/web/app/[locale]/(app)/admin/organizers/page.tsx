import { getTranslations, setRequestLocale } from 'next-intl/server';
import { OrganizersAdmin } from '@/components/admin/OrganizersAdmin';
import { HomeFrame } from '@/components/layout/HomeFrame';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'admin' }))('title') };
}

/**
 * Who may start trips (docs/plans/security-review.md, S11). Administrators
 * only: the server refuses everyone else, and the screen says so.
 */
export default async function OrganizersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('admin');
  return (
    <HomeFrame>
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <div>
          <h1 className="font-display text-4xl">{t('title')}</h1>
          <p className="mt-2 text-text-muted">{t('intro')}</p>
        </div>
        <OrganizersAdmin />
      </div>
    </HomeFrame>
  );
}
