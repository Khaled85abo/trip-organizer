import { setRequestLocale } from 'next-intl/server';
import { PassportScreen } from '@/components/passport/Passport';

/** The trip passport (docs/plans/day-companions.md, section 8). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <PassportScreen tripId={tripId} />;
}
