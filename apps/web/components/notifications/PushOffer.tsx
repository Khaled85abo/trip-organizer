'use client';

import { BellRing } from 'lucide-react';
import { useNow, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { utcToZonedDate } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { addDays } from '@/lib/offline/keep';
import type { TripInfo } from '@/lib/parse/timeline';
import type { PushState } from '@/lib/pwa/push';
import { usePhoneNotifications } from '@/lib/pwa/usePush';
import { useLocal, writeLocal } from '@/lib/storage/local';

/**
 * The one card that asks about notifications on this phone (docs/plans/web-push.md,
 * D4): on My Trip, from a week before a trip until its end, only where this
 * phone can take them and nobody has answered yet. *Not now* hides it for 30
 * days; once the browser has said no it never shows again. On an iPhone in
 * Safari's tab it says to add the app to the Home Screen first. `otherwise` is
 * shown when it has nothing to ask: one question at a time.
 */
export const OFFER_DISMISSED = 'to_pushoffer:dismissed';
const QUIET_DAYS = 30;
const DAYS_BEFORE = 7;

export function pushOffer(input: {
  state: PushState | null;
  available: boolean | null;
  trip: Pick<TripInfo, 'startDate' | 'endDate' | 'timeZone'>;
  now: Date;
  dismissedAt: number | null;
}): 'offer' | 'install' | null {
  const { state, trip, now } = input;
  if (input.available !== true || (state !== 'off' && state !== 'install-first')) return null;
  if (input.dismissedAt && now.getTime() - input.dismissedAt < QUIET_DAYS * 86_400_000) return null;
  // The trip's dates are instants (its first and last midnight); compare calendar days in its zone.
  const day = (instant: Date) => utcToZonedDate(instant, trip.timeZone);
  const start = new Date(trip.startDate);
  const end = new Date(trip.endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const today = day(now);
  if (today < addDays(day(start), -DAYS_BEFORE) || today > day(end)) return null;
  return state === 'off' ? 'offer' : 'install';
}

export function PushOffer({ trip, otherwise }: { trip: TripInfo; otherwise?: ReactNode }) {
  const t = useTranslations('notificationSettings.offer');
  const te = useTranslations();
  const now = useNow({ updateInterval: 60 * 60_000 });
  const phone = usePhoneNotifications();
  const dismissed = useLocal(OFFER_DISMISSED);
  const kind = pushOffer({
    state: phone.state,
    available: phone.available,
    trip,
    now,
    dismissedAt: dismissed ? Number(dismissed) || null : null,
  });
  if (!kind) return otherwise;
  const notNow = () => writeLocal(OFFER_DISMISSED, String(Date.now()));

  return (
    <section
      aria-labelledby="push-offer-title"
      className="glass flex flex-col gap-3 rounded-card p-4 shadow-card sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-pill bg-primary/12 text-primary">
          <BellRing aria-hidden className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="push-offer-title" className="text-lg font-extrabold text-text">
            {t('title')}
          </h2>
          <p className="text-sm text-text-muted">
            {kind === 'offer' ? t('body') : t('installFirst')}
          </p>
        </div>
      </div>
      {phone.error ? <Notice tone="danger">{te(phone.error as 'errors.GENERIC')}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {kind === 'offer' ? (
          <Button onClick={() => void phone.turnOn()} disabled={phone.busy}>
            {t('turnOn')}
          </Button>
        ) : null}
        <Button variant="ghost" onClick={notNow}>
          {t('notNow')}
        </Button>
      </div>
    </section>
  );
}
