import { setRequestLocale } from 'next-intl/server';
import { AllergyCardScreen } from '@/components/allergyCard/AllergyCard';

/** The allergy card in the destination's language (docs/plans/day-companions.md, section 2). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <AllergyCardScreen tripId={tripId} />;
}
