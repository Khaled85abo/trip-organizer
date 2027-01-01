'use client';

import { useNow, useTranslations } from 'next-intl';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt, type ArtKind } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useTripWishes } from '@/lib/parse/playful';
import type { TripInfo } from '@/lib/parse/timeline';
import { useLocal, writeLocal } from '@/lib/storage/local';
import { offerKey, usePassed } from './passed';

const fan: ArtKind[] = ['kayak', 'pizza', 'balloon'];

/**
 * The one card that invites to the wish cards: on My Trip until the trip
 * starts, for a member who has not answered any. *Not now* puts it away for
 * good; the cards stay in the Settings sheet. No notification is ever sent.
 */
export function WishOffer({ trip }: { trip: TripInfo }) {
  const t = useTranslations('wishes');
  const now = useNow({ updateInterval: 60 * 60_000 });
  const dismissed = useLocal(offerKey(trip.id));
  const passed = usePassed(trip.id);
  const open =
    trip.status !== 'archived' && new Date(trip.startDate) > now && !dismissed && !passed.length;
  const { data: wishes } = useTripWishes(trip.id, open);
  if (!open || !wishes || wishes.mine.length) return null;
  return (
    <section
      aria-labelledby="wish-offer"
      className="idea-table flex items-center gap-4 rounded-card p-4 sm:p-5"
    >
      <span
        aria-hidden
        className="me-1 flex shrink-0 flex-col items-center -space-y-5 sm:flex-row sm:-space-x-5 sm:space-y-0"
      >
        {fan.map((art, i) => (
          <Bubble
            key={art}
            tone={artTone(art)}
            className={cx(
              'size-14 sm:size-16',
              i === 1
                ? 'z-10 translate-x-2.5 rtl:-translate-x-2.5 sm:translate-x-0 sm:-translate-y-2 sm:rtl:translate-x-0'
                : '',
            )}
          >
            <ModuleArt kind={art} live />
          </Bubble>
        ))}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <h2 id="wish-offer" className="text-lg font-extrabold leading-tight text-text">
            {t('offerTitle')}
          </h2>
          <p className="text-sm text-text-muted">{t('offerBody')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={`/trips/${trip.id}/wishes`}>{t('offerPlay')}</Link>
          </Button>
          <Button variant="ghost" onClick={() => writeLocal(offerKey(trip.id), '1')}>
            {t('offerLater')}
          </Button>
        </div>
      </div>
    </section>
  );
}
