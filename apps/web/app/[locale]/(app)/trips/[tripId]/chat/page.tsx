import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ChatHub } from '@/components/chat/ChatHub';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'tripNav' }))('chat') };
}

/** The menu's Chat: the group chat, or a private line to the organizers. */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <ChatHub tripId={tripId} />;
}
