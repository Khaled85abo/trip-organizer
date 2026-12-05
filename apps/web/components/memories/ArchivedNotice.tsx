'use client';

import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Bubble } from '@/components/art/Bubble';
import { ModuleArt } from '@/components/art/ModuleArt';
import { Link } from '@/i18n/navigation';
import { useTimeline } from '@/lib/parse/timeline';

/**
 * Shown at the top of an archived trip (docs/04-features.md#archive-and-memories):
 * a keepsake, not a dead end. Everything stays readable for the people who
 * were there, and photos and videos can still be added, years later too.
 */
export function ArchivedNotice({ tripId }: { tripId: string }) {
  const t = useTranslations('memories');
  const { data } = useTimeline(tripId);
  if (data?.trip.status !== 'archived') return null;
  return (
    <Link
      href={`/trips/${tripId}/photos`}
      className="card flex items-center gap-3 p-3 pe-4 transition-transform active:scale-[0.99]"
    >
      <Bubble tone="rose" className="size-12 shrink-0">
        <ModuleArt kind="camera" live />
      </Bubble>
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-text">{t('archivedTitle')}</span>
        <span className="block text-sm text-text-muted">{t('archivedBody')}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-text-muted rtl:-scale-x-100" />
    </Link>
  );
}
