import { setRequestLocale } from 'next-intl/server';
import { ConsentForm } from '@/components/profile/ConsentForm';

export default async function WelcomePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; tripId: string }>;
  searchParams: Promise<{ again?: string }>;
}) {
  const { locale, tripId } = await params;
  const { again } = await searchParams;
  setRequestLocale(locale);
  return <ConsentForm tripId={tripId} firstTime={!again} />;
}
