import { setRequestLocale } from 'next-intl/server';
import { EmergencyCard } from '@/components/emergency/EmergencyCard';

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <EmergencyCard tripId={tripId} />;
}
