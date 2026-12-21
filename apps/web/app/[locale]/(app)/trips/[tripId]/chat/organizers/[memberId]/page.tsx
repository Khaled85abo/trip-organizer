import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { Conversation } from '@/components/chat/Conversation';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'chat' }))('lines.title') };
}

/** For organizers: one member's private line to them. */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string; memberId: string }>;
}) {
  const { locale, tripId, memberId } = await params;
  setRequestLocale(locale);
  return (
    <Suspense>
      <Conversation tripId={tripId} target={{ kind: 'organizers', memberId }} />
    </Suspense>
  );
}
