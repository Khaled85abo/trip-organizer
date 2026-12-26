import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { RoleView } from '@/components/guide/RoleView';
import { routing } from '@/i18n/routing';
import { guideRoles, isGuideRole } from '@/lib/guide/topics';

type Params = Promise<{ locale: string; role: string }>;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => guideRoles.map((role) => ({ locale, role })));
}

export async function generateMetadata({ params }: { params: Params }) {
  const { locale, role } = await params;
  if (!isGuideRole(role)) return {};
  const t = await getTranslations({ locale, namespace: 'guide' });
  return { title: t(`roles.${role}.title`), description: t(`roles.${role}.body`) };
}

export default async function RolePage({ params }: { params: Params }) {
  const { locale, role } = await params;
  setRequestLocale(locale);
  if (!isGuideRole(role)) notFound();
  return <RoleView role={role} locale={locale} />;
}
