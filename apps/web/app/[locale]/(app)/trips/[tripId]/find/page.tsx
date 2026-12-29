import { setRequestLocale } from 'next-intl/server';
import { FindGroupScreen } from '@/components/find/FindGroup';

/** Find the group: compass and beacon (docs/plans/day-companions.md, section 4). */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; tripId: string }>;
  searchParams: Promise<{ step?: string }>;
}) {
  const { locale, tripId } = await params;
  const { step } = await searchParams;
  setRequestLocale(locale);
  return (
    <FindGroupScreen
      tripId={tripId}
      step={step && /^[A-Za-z0-9]{1,32}$/.test(step) ? step : undefined}
    />
  );
}
