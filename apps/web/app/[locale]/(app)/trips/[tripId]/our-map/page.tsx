import { setRequestLocale } from 'next-intl/server';
import { OurMap } from '@/components/moments/OurMap';

/** The places members recommend to each other (docs/plans/shared-moments.md, section 3). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <OurMap tripId={tripId} />;
}
