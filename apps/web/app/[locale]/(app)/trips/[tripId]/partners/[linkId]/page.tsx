import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { PartnerPreview } from '@/components/preview/PartnerPreview';
import { isObjectId } from '@/lib/ids';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'preview' }))('partners.title') };
}

/** A partner's page as its link shows it, for organizers (docs/plans/close-at-hand.md, section 3). */
export default async function PartnerPreviewPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string; linkId: string }>;
}) {
  const { locale, tripId, linkId } = await params;
  if (!isObjectId(linkId)) notFound();
  setRequestLocale(locale);
  return <PartnerPreview tripId={tripId} linkId={linkId} />;
}
