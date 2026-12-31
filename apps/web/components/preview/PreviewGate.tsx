'use client';

import { Eye } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { hasNeeds } from '@trip-organizer/shared';
import { ModuleArt } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useTripSegment } from '@/lib/navigation/place';
import { onPreviewRefused, stopPreview, usePreview, type Persona } from '@/lib/preview/preview';
import { closedInPreview, type Closed } from '@/lib/preview/screens';

/** How long the strip says that nothing was sent. */
const SAID_FOR_MS = 5_000;

/**
 * Around every screen of a trip: while an organizer sees the trip as somebody
 * else (docs/plans/close-at-hand.md, section 3), a strip says so and ends it,
 * and what is not part of the others' trip, or belongs to one person, gives
 * way to a word about it.
 */
export function PreviewGate({ tripId, children }: { tripId: string; children: ReactNode }) {
  const persona = usePreview(tripId);
  const segment = useTripSegment();
  if (!persona) return children;
  const closed = closedInPreview(segment, persona.kind);
  return (
    <>
      <Strip persona={persona} />
      {closed ? <Screenless why={closed} tripId={tripId} /> : children}
    </>
  );
}

function Strip({ persona }: { persona: Persona }) {
  const t = useTranslations('preview');
  const [refused, setRefused] = useState(0);
  useEffect(() => onPreviewRefused(() => setRefused((n) => n + 1)), []);
  useEffect(() => {
    if (!refused) return;
    const timer = setTimeout(() => setRefused(0), SAID_FOR_MS);
    return () => clearTimeout(timer);
  }, [refused]);
  return (
    <section
      aria-label={t('strip.label')}
      className={cx(
        'no-print sticky top-[max(0.5rem,env(safe-area-inset-top))] z-30 mb-4 flex items-center gap-3 rounded-card py-2 ps-3 pe-2 text-sm text-text shadow-raised ring-2 ring-inset transition-colors',
        'bg-[color-mix(in_srgb,var(--color-surface-raised)_96%,transparent)] backdrop-blur-xl',
        refused ? 'ring-accent' : 'ring-primary/60',
      )}
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-pill bg-primary text-on-primary"
      >
        <Eye className="size-5" />
      </span>
      <div className="min-w-0 flex-1 leading-snug">
        <p className="font-bold">
          {t(`strip.${persona.kind}`)}
          {hasNeeds(persona.profile) ? ` · ${t('strip.withNeeds')}` : ''}
        </p>
        <p role="status" className={refused ? 'font-semibold' : 'text-text-muted'}>
          {refused ? t('strip.refused') : t('strip.nothingSent')}
        </p>
      </div>
      <Button variant="secondary" onClick={() => stopPreview(window.location.href)}>
        {t('strip.stop')}
      </Button>
    </section>
  );
}

function Screenless({ why, tripId }: { why: Closed; tripId: string }) {
  const t = useTranslations('preview');
  return (
    <EmptyState
      illustration={<ModuleArt kind="theatre" live />}
      title={t(`closed.${why}.title`)}
      body={t(`closed.${why}.body`)}
    >
      <Button variant="secondary" asChild>
        <Link href={`/trips/${tripId}`}>{t('closed.back')}</Link>
      </Button>
    </EmptyState>
  );
}
