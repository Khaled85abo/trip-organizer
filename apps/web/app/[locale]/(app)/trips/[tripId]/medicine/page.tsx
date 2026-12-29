import { setRequestLocale } from 'next-intl/server';
import { MedicineScreen } from '@/components/quietHelpers/Medicine';

/** Medication that follows the clock, on this phone only (docs/plans/quiet-helpers.md, section 5). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <MedicineScreen tripId={tripId} />;
}
