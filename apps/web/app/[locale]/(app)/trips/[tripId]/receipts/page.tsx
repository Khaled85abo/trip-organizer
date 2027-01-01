import { setRequestLocale } from 'next-intl/server';
import { Receipts } from '@/components/receipts/Receipts';

/** Receipts the organizers pay back (docs/plans/in-good-company.md, section 7). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <Receipts tripId={tripId} />;
}
