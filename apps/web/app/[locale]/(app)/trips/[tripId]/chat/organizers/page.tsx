import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { Conversation } from '@/components/chat/Conversation';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'chat' }))('organizers.title') };
}

/** A member's private line to the organizers. */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return (
    <Suspense>
      <Conversation tripId={tripId} target={{ kind: 'organizers' }} />
    </Suspense>
  );
}
