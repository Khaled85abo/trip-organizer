import { setRequestLocale } from 'next-intl/server';
import { NameGame } from '@/components/quietHelpers/NameGame';

/** One minute with the faces of who's who (docs/plans/quiet-helpers.md, section 4). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <NameGame tripId={tripId} />;
}
