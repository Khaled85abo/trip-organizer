import { setRequestLocale } from 'next-intl/server';
import { TodayPictureScreen } from '@/components/day/TodayPicture';

/** Today as a picture for the lock screen (docs/plans/day-companions.md, section 3). */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; tripId: string }>;
  searchParams: Promise<{ day?: string }>;
}) {
  const { locale, tripId } = await params;
  const { day } = await searchParams;
  setRequestLocale(locale);
  return (
    <TodayPictureScreen
      tripId={tripId}
      day={day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined}
    />
  );
}
