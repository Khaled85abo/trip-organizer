'use client';

import { Bell, MapPin } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { ModePreference } from '@trip-organizer/shared';
import { ExpandableCard } from '@/components/motion/ExpandableCard';
import { TripListView } from '@/components/trip/TripList';
import { AllergenChip } from '@/components/ui/AllergenChip';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import type { TripSummary } from '@/lib/parse/trips';

export const sampleTrips: TripSummary[] = [
  {
    id: 'demoArchipelago',
    title: { default: 'Archipelago kick-off', i18n: { sv: 'Kick-off i skärgården' } },
    startDate: '2027-06-17T22:00:00.000Z',
    endDate: '2027-06-19T22:00:00.000Z',
    timeZone: 'Europe/Stockholm',
    themeId: 'archipelago',
    mode: 'auto',
    emoji: '⛵',
    status: 'planning',
    role: 'owner',
  },
  {
    id: 'demoAurora',
    title: { default: 'Northern lights weekend', i18n: { sv: 'Norrskenshelg' } },
    startDate: '2027-01-14T23:00:00.000Z',
    endDate: '2027-01-16T23:00:00.000Z',
    timeZone: 'Europe/Stockholm',
    themeId: 'winter-aurora',
    mode: 'auto',
    emoji: '🌌',
    status: 'planning',
    role: 'member',
  },
];

/** Everything built so far, in whatever theme surrounds it. Used by the theme gallery and Storybook. */
export function ThemeShowcase() {
  const t = useTranslations();
  const [mode, setMode] = useState<ModePreference>('auto');
  return (
    <div className="flex flex-col gap-6">
      <section className="overflow-hidden rounded-card">
        <div className="bg-hero p-6 text-on-hero">
          <p className="text-sm opacity-90">{t('app.name')}</p>
          <h2 className="font-display text-3xl">{t('landing.title')}</h2>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button>{t('landing.signIn')}</Button>
        <Button variant="secondary">{t('trips.retry')}</Button>
        <Button variant="ghost">{t('trip.back')}</Button>
        <Badge tone="primary">{t('trips.role.owner')}</Badge>
        <Badge tone="accent">
          <Bell aria-hidden className="size-3" /> 2
        </Badge>
        <Badge>{t('trips.role.member')}</Badge>
        <Avatar name="Layla Haddad" />
        <Avatar name="Erik Holm" size="sm" />
      </div>

      <div className="flex flex-wrap gap-2">
        <AllergenChip code="peanuts" severity="severe" />
        <AllergenChip code="milk" severity="allergy" />
        <AllergenChip code="cereals_gluten" severity="intolerance" />
      </div>

      <SegmentedControl<ModePreference>
        label={t('appearance.mode.label')}
        value={mode}
        onChange={setMode}
        options={[
          { value: 'auto', label: t('appearance.mode.auto') },
          { value: 'light', label: t('appearance.mode.light') },
          { value: 'dark', label: t('appearance.mode.dark') },
        ]}
      />

      <ExpandableCard
        closeLabel={t('trip.back')}
        summary={
          <div className="flex items-center gap-3">
            <MapPin aria-hidden className="size-5 text-primary" />
            <div>
              <p className="font-display text-lg">Lunch · Sjökrogen</p>
              <p className="text-sm text-text-muted">12:30</p>
            </div>
          </div>
        }
        detail={<p className="text-text-muted">{t('trip.comingSoon')}</p>}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>

      <TripListView trips={sampleTrips} loading={false} failed={false} />
      <div className="card">
        <TripListView trips={[]} loading={false} failed={false} />
      </div>
    </div>
  );
}
