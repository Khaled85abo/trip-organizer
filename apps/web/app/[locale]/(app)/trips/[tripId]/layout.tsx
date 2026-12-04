import { setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { isOrganizerRole, isThemeId, type ThemeId } from '@trip-organizer/shared';
import { auth } from '@/auth';
import { AppShell } from '@/components/layout/AppShell';
import { TripHeader } from '@/components/trip/TripHeader';
import { TripNav } from '@/components/trip/TripNav';
import { readAppearance } from '@/lib/appearance/server';
import { getMyMembership, getTrip } from '@/lib/parse/server';
import { ThemeScope } from '@/lib/theme/ThemeScope';

/**
 * Inside a trip, the whole screen takes the trip's theme: colours, fonts,
 * ambient layer and motion personality (ADR-0003). Organizers see the
 * planning tabs; the server decides, the tabs only reflect it.
 */
export default async function TripLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  const session = await auth();
  const token = session?.parseSessionToken;
  const trip = token ? await getTrip(tripId, token) : null;
  const membership =
    trip && token && session?.user?.id
      ? await getMyMembership(tripId, session.user.id, token)
      : null;
  const { mode, previewTheme } = await readAppearance();
  const themeId: ThemeId = trip && isThemeId(trip.theme.id) ? trip.theme.id : 'home';

  return (
    <ThemeScope themeId={themeId} mode={mode} accent={trip?.theme.accent} className="min-h-dvh">
      <AppShell
        userName={session?.user?.name ?? session?.user?.email ?? ''}
        previewTheme={previewTheme}
      >
        {trip ? (
          <div className="flex flex-col gap-4">
            <TripHeader trip={trip} />
            <TripNav
              tripId={tripId}
              organizer={Boolean(membership && isOrganizerRole(membership.role))}
            />
            {children}
          </div>
        ) : (
          children
        )}
      </AppShell>
    </ThemeScope>
  );
}
