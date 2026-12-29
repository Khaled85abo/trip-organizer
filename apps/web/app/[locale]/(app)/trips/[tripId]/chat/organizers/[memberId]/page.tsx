import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { Conversation } from '@/components/chat/Conversation';
import { isObjectId } from '@/lib/ids';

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
  if (!isObjectId(memberId)) notFound();
  setRequestLocale(locale);
  return (
    <Suspense>
      <Conversation tripId={tripId} target={{ kind: 'organizers', memberId }} />
    </Suspense>
  );
}
