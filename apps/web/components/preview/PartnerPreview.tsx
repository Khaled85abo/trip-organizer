'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { KitchenView } from '@/components/partner-view/KitchenView';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import type { PartnerView } from '@/lib/partner/types';

/**
 * *See their page* (docs/plans/close-at-hand.md, section 3): a partner's page
 * exactly as its link shows it, for the organizers who made the link. The
 * partner's buttons are there and do nothing, and looking is not counted.
 */
export function PartnerPreview({ tripId, linkId }: { tripId: string; linkId: string }) {
  const t = useTranslations('preview.partners');
  const tr = useTranslations();
  const { sessionToken } = useParseSession();
  const { data, error } = useQuery({
    queryKey: ['trip', tripId, 'partnerPreview', linkId],
    enabled: Boolean(sessionToken),
    queryFn: () => cloud<PartnerView>('partnerPreview', { linkId }, sessionToken),
    // What the partner would read now, not the page of the last visit.
    gcTime: 0,
  });
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <Button variant="ghost" asChild className="no-print w-fit">
        <Link href={`/trips/${tripId}/partners`}>
          <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" />
          {t('toPartners')}
        </Link>
      </Button>
      {error ? (
        <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice>
      ) : !data ? (
        <Skeleton className="h-96 rounded-card" />
      ) : (
        <>
          <Notice className="no-print">{t('theirPage', { partner: data.partner.name })}</Notice>
          <KitchenView preview initial={data} />
        </>
      )}
    </div>
  );
}
