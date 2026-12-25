'use client';

import { HeartPulse, Hospital, Phone, Siren, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { worstSeverity } from '@trip-organizer/shared';
import { AllergenChip } from '@/components/ui/AllergenChip';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { useTimeline } from '@/lib/parse/timeline';
import { ltr } from '@/lib/text/bidi';

const tel = (phone: string) => `tel:${phone.replace(/[^+0-9]/g, '')}`;

/**
 * The emergency card (docs/04-features.md#emergency-card-p2): the emergency
 * number, the trip's contacts, the nearest hospital, and the member's own
 * critical needs, always one tap away. Big targets, high contrast, no theme
 * colour for safety information.
 */
export function EmergencyCard({ tripId }: { tripId: string }) {
  const t = useTranslations('emergency');
  const tp = useTranslations('profile');
  const { data } = useTimeline(tripId);
  if (!data) return <Skeleton className="h-96" />;
  const { emergency, contacts } = data.trip.settings;
  const profile = data.profile;
  const severe = worstSeverity(profile);
  const accessibility = Object.entries(profile?.accessibility ?? {}).filter(
    ([k, v]) => v === true && k !== 'note',
  );

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <a
        href={tel(emergency.number)}
        className="flex min-h-20 items-center justify-center gap-3 rounded-card bg-allergen-severe px-6 text-2xl font-bold text-on-allergen-severe shadow-raised"
      >
        <Siren aria-hidden className="size-8" />
        {t('call', { number: ltr(emergency.number) })}
      </a>
      <p className="text-center text-sm text-text-muted">{t('callHint')}</p>

      {contacts.length ? (
        <section className="card flex flex-col gap-2 p-5">
          <h2 className="font-display text-xl">{t('contacts')}</h2>
          {contacts.map((c) => (
            <a
              key={c.phone}
              href={tel(c.phone)}
              className="flex min-h-14 items-center gap-3 rounded-control bg-surface-sunken px-4"
            >
              <Phone aria-hidden className="size-5 text-primary" />
              <span className="flex-1">
                <span className="block font-semibold">{c.name}</span>
                {c.role ? <span className="block text-sm text-text-muted">{c.role}</span> : null}
              </span>
              <span className="font-mono tabular-nums">{ltr(c.phone)}</span>
            </a>
          ))}
        </section>
      ) : null}

      {emergency.hospital ? (
        <section className="card flex flex-col gap-2 p-5">
          <h2 className="flex items-center gap-2 font-display text-xl">
            <Hospital aria-hidden className="size-5 text-primary" />
            {t('hospital')}
          </h2>
          <p className="font-semibold">{emergency.hospital.name}</p>
          {emergency.hospital.address ? (
            <p className="text-sm">{emergency.hospital.address}</p>
          ) : null}
          {emergency.hospital.phone ? (
            <a
              href={tel(emergency.hospital.phone)}
              className="inline-flex min-h-11 items-center gap-2 font-medium text-primary"
            >
              <Phone aria-hidden className="size-4" />
              {ltr(emergency.hospital.phone)}
            </a>
          ) : null}
        </section>
      ) : null}

      <section className="card flex flex-col gap-3 p-5">
        <h2 className="flex items-center gap-2 font-display text-xl">
          <HeartPulse aria-hidden className="size-5 text-primary" />
          {t('myNeeds')}
        </h2>
        {profile &&
        (profile.allergies.length ||
          profile.intolerances.length ||
          accessibility.length ||
          profile.dietType !== 'none') ? (
          <>
            {severe === 'severe' ? <p className="text-lg font-bold">{t('severeSummary')}</p> : null}
            <div className="flex flex-wrap gap-2">
              {profile.allergies.map((a) => (
                <AllergenChip key={a.code} code={a.code} severity={a.severity} />
              ))}
              {profile.intolerances.map((i, n) =>
                i.code ? <AllergenChip key={n} code={i.code} severity={i.severity} /> : null,
              )}
            </div>
            {profile.allergies.some((a) => a.adrenalinePen) ? (
              <p className="font-bold">{t('pen')}</p>
            ) : null}
            {profile.dietType !== 'none' ? <p>{tp(`dietTypes.${profile.dietType}`)}</p> : null}
            {accessibility.map(([k]) => (
              <p key={k}>{tp(`accessibilityOptions.${k as 'wheelchair'}`)}</p>
            ))}
          </>
        ) : (
          <p className="text-text-muted">{t('noNeeds')}</p>
        )}
        {profile?.emergencyContact ? (
          <a
            href={tel(profile.emergencyContact.phone)}
            className="flex min-h-14 items-center gap-3 rounded-control bg-surface-sunken px-4"
          >
            <UserRound aria-hidden className="size-5 text-primary" />
            <span className="flex-1">
              <span className="block text-sm text-text-muted">{t('myContact')}</span>
              <span className="block font-semibold">
                {profile.emergencyContact.name}
                {profile.emergencyContact.relation ? ` (${profile.emergencyContact.relation})` : ''}
              </span>
            </span>
            <span className="font-mono tabular-nums">{ltr(profile.emergencyContact.phone)}</span>
          </a>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {profile &&
          (profile.allergies.length ||
            profile.intolerances.length ||
            profile.dietType !== 'none') ? (
            <Button asChild className="w-fit">
              <Link href={`/trips/${tripId}/allergy-card`}>{t('allergyCard')}</Link>
            </Button>
          ) : null}
          <Button asChild variant="secondary" className="w-fit">
            <Link href="/profile">{t('editProfile')}</Link>
          </Button>
        </div>
      </section>

      {data.me.isOrganizer ? (
        <p className="text-sm text-text-muted">
          {t('organizerHint')}{' '}
          <Link href={`/trips/${tripId}/dashboard`} className="text-primary underline">
            {t('organizerLink')}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
