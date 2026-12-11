'use client';

import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Link } from '@/i18n/navigation';
import { useCanStartTrips } from '@/lib/parse/trips';

/**
 * Starting a trip is for organizers (and new accounts with no trips yet):
 * members never see these, and the server refuses them anyway.
 */

/** The trip list's "Plan a trip" button, shown only to people who may start one. */
export function NewTripButton() {
  const t = useTranslations('trips');
  if (!useCanStartTrips()) return null;
  return (
    <Button asChild>
      <Link href="/trips/new">
        <Plus aria-hidden className="size-4" />
        {t('new')}
      </Link>
    </Button>
  );
}

/** Shows the trip wizard only to people who may start a trip; others are sent back to their trips. */
export function StartTripGate({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const allowed = useCanStartTrips();
  if (allowed === undefined) return null;
  if (!allowed)
    return (
      <EmptyState title={t('wizard.organizersOnly.title')} body={t('wizard.organizersOnly.body')}>
        <Button asChild variant="secondary">
          <Link href="/trips">{t('trip.back')}</Link>
        </Button>
      </EmptyState>
    );
  return <>{children}</>;
}
