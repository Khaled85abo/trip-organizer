'use client';

import { FileInput } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button, type ButtonSize } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';

/** To the page that reads bookings from the organizer's own files. */
export function ImportLink({ tripId, size }: { tripId: string; size?: ButtonSize }) {
  const t = useTranslations('bookings');
  return (
    <Button asChild variant="secondary" size={size} className="shrink-0">
      <Link href={`/trips/${tripId}/plan/import`}>
        <FileInput aria-hidden className="size-4" />
        {t('title')}
      </Link>
    </Button>
  );
}
