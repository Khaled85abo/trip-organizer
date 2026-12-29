'use client';

import { Eye } from 'lucide-react';
import { useLocale, useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  dietTypes,
  eu14Allergens,
  facilityNeeds,
  pickText,
  travelProfileSchema,
  type AllergenCode,
  type FacilityNeed,
  type TravelProfile,
} from '@trip-organizer/shared';
import { ChipToggles } from '@/components/plan/helpers';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, Select, Switch } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { RowArt, RowCard } from '@/components/ui/RowCard';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { getPathname, Link } from '@/i18n/navigation';
import { partnerArt, usePartnerLinks, usePartners } from '@/lib/parse/partners';
import { useTimeline } from '@/lib/parse/timeline';
import { startPreview, type Persona } from '@/lib/preview/preview';

/**
 * *See the trip as…* (docs/plans/close-at-hand.md, section 3): an organizer
 * picks who to be for a moment, with needs from a list and never a real
 * member's, and looks at the trip the way they would. The partners' pages are
 * a tap away too.
 */
export function SeeAs({ tripId }: { tripId: string }) {
  const t = useTranslations('preview');
  const tp = useTranslations('profile');
  const ta = useTranslations('allergens');
  const locale = useLocale();
  const { data: timeline } = useTimeline(tripId);
  const [kind, setKind] = useState<Persona['kind']>('member');
  const [diet, setDiet] = useState<TravelProfile['dietType']>('none');
  const [allergens, setAllergens] = useState<AllergenCode[]>([]);
  const [severe, setSevere] = useState(false);
  const [noAlcohol, setNoAlcohol] = useState(false);
  const [needs, setNeeds] = useState<FacilityNeed[]>([]);

  if (!timeline) return <Skeleton className="h-96 rounded-card" />;
  if (!timeline.me.isOrganizer) return <EmptyState title={t('closed.organizers.title')} />;

  const start = () =>
    startPreview(
      tripId,
      {
        kind,
        profile: travelProfileSchema.parse({
          dietType: diet,
          allergies: allergens.map((code) => ({ code, severity: severe ? 'severe' : 'allergy' })),
          alcohol: noAlcohol ? 'no' : 'no_preference',
          accessibility: Object.fromEntries(needs.map((need) => [need, true])),
        }),
      },
      getPathname({ href: `/trips/${tripId}`, locale }),
    );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHero art="theatre" title={t('title')} tagline={t('tagline')} />
      <section className="card flex flex-col gap-5 p-4 sm:p-5">
        <SegmentedControl
          label={t('who')}
          value={kind}
          onChange={setKind}
          options={[
            { value: 'member', label: t('member') },
            { value: 'guide', label: t('guide') },
          ]}
        />
        <p className="text-sm text-text-muted">{t('needsHint')}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('diet')}>
            <Select
              value={diet}
              onChange={(e) => setDiet(e.target.value as TravelProfile['dietType'])}
            >
              {dietTypes.map((d) => (
                <option key={d} value={d}>
                  {tp(`dietTypes.${d}`)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="self-end sm:pb-2">
            <Switch checked={noAlcohol} onChange={setNoAlcohol} label={t('noAlcohol')} />
          </div>
        </div>
        <ChipToggles
          label={t('allergens')}
          options={eu14Allergens}
          value={allergens}
          onChange={setAllergens}
          render={(code) => ta(`codes.${code}`)}
        />
        {allergens.length ? (
          <Switch checked={severe} onChange={setSevere} label={t('severe')} />
        ) : null}
        <ChipToggles
          label={t('access')}
          options={facilityNeeds}
          value={needs}
          onChange={setNeeds}
          render={(need) => tp(`accessibilityOptions.${need}`)}
        />
        <Button size="lg" onClick={start} className="w-full sm:w-fit">
          <Eye aria-hidden className="size-5" />
          {t('start')}
        </Button>
      </section>
      <Notice>{t('safe')}</Notice>
      <PartnerPages tripId={tripId} />
    </div>
  );
}

/** The pages partners get, one row per link that works today. */
function PartnerPages({ tripId }: { tripId: string }) {
  const t = useTranslations('preview.partners');
  const locale = useLocale();
  const { data: timeline } = useTimeline(tripId);
  const { data: partners = [] } = usePartners(tripId);
  const { data: links } = usePartnerLinks(tripId);
  const now = useNow();
  const live = (links ?? []).filter((l) => !l.revokedAt && Date.parse(l.expiresAt) > now.getTime());
  const titles = new Map((timeline?.activities ?? []).map((a) => [a.id, a.title]));
  if (!links || timeline?.trip.status === 'archived') return null;
  return (
    <section className="flex flex-col gap-3">
      <SectionHeading title={t('title')} hint={t('hint')} />
      {live.length ? (
        <ul className="flex flex-col gap-3">
          {live.map((link) => {
            const partner = partners.find((p) => p.id === link.partnerId);
            return (
              <li key={link.id}>
                <RowCard
                  href={`/trips/${tripId}/partners/${link.id}`}
                  leading={<RowArt art={partnerArt[partner?.type ?? 'other']} />}
                  title={partner?.name ?? t('unnamed')}
                  subtitle={link.activityIds
                    .map((id) => pickText(titles.get(id), locale))
                    .filter(Boolean)
                    .join(', ')}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-1 text-text-muted">
          {t('none')}{' '}
          <Link href={`/trips/${tripId}/partners`} className="font-bold text-primary underline">
            {t('toPartners')}
          </Link>
        </p>
      )}
    </section>
  );
}
