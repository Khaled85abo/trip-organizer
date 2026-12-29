import { setRequestLocale } from 'next-intl/server';
import { Soundtrack } from '@/components/soundtrack/Soundtrack';

/** The group's songs and its shared playlist (docs/plans/in-good-company.md, section 4). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <Soundtrack tripId={tripId} />;
}
