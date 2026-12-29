import { setRequestLocale } from 'next-intl/server';
import { TripQuestions } from '@/components/quietHelpers/TripQuestions';

/** The trip's questions, answered once for everyone (docs/plans/quiet-helpers.md, section 3). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <TripQuestions tripId={tripId} />;
}
