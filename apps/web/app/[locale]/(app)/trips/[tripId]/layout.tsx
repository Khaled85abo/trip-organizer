import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { isGuideRole, isOrganizerRole, isThemeId, type ThemeId } from '@trip-organizer/shared';
import { auth } from '@/auth';
import { SharingKeeper } from '@/components/help/Help';
import { LocationShareKeeper } from '@/components/location/LocationSharing';
import { SafetyPrompt } from '@/components/safety/SafetyPrompt';
import { AppShell } from '@/components/layout/AppShell';
import { TripCover } from '@/components/trip/TripCover';
import { TripHeader } from '@/components/trip/TripHeader';
import { TripBackdropSwitch, TripHeaderSwitch } from '@/components/weather/TripChrome';
import { WeatherSceneProvider } from '@/components/weather/WeatherSceneProvider';
import { readAppearance } from '@/lib/appearance/server';
import { isObjectId } from '@/lib/ids';
import { TripFocusProvider } from '@/lib/trip/focus';
import { getMyMembership, getTrip } from '@/lib/parse/server';
import { ThemeScope } from '@/lib/theme/ThemeScope';

/**
 * Inside a trip, the whole screen takes the trip's theme: colours, fonts,
 * scenery, ambient layer and motion personality (ADR-0003). Organizers see
 * the planning tab and tools; the server decides, the tabs only reflect it.
 * The top of the screen is the trip's cover photo, set by an organizer; a
 * trip without one shows only its theme's sky, never generated scenery.
 */
export default async function TripLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  if (!isObjectId(tripId)) notFound();
  setRequestLocale(locale);
  const session = await auth();
  const token = session?.parseSessionToken;
  const trip = token ? await getTrip(tripId, token) : null;
  const membership =
    trip && token && session?.user?.id
      ? await getMyMembership(tripId, session.user.id, token)
      : null;
  const { mode, previewTheme } = await readAppearance();
  const t = await getTranslations('trip');
  const themeId: ThemeId = trip && isThemeId(trip.theme.id) ? trip.theme.id : 'home';

  const shell = (
    <AppShell
      userName={session?.user?.name ?? session?.user?.email ?? ''}
      userEmail={session?.user?.email ?? null}
      previewTheme={previewTheme}
      themeId={themeId}
      nav={
        trip
          ? {
              kind: 'trip',
              tripId,
              organizer: Boolean(membership && isOrganizerRole(membership.role)),
              guide: Boolean(membership && isGuideRole(membership.role)),
              memories: trip.status === 'wrapped' || trip.status === 'archived',
            }
          : { kind: 'home' }
      }
      header={trip ? <TripHeaderSwitch header={<TripHeader trip={trip} />} /> : undefined}
      scenery={!trip}
      backdrop={
        trip ? (
          <TripBackdropSwitch
            backdrop={
              trip.coverInfo ? <TripCover tripId={trip.objectId} alt={t('coverAlt')} /> : null
            }
          />
        ) : undefined
      }
    >
      {children}
      {trip ? <SharingKeeper tripId={tripId} /> : null}
      {trip ? <LocationShareKeeper tripId={tripId} /> : null}
      {trip ? <SafetyPrompt tripId={tripId} /> : null}
    </AppShell>
  );

  return (
    <ThemeScope themeId={themeId} mode={mode} accent={trip?.theme.accent} className="min-h-dvh">
      {/* My Trip's weather scene, badge and bell (docs/plans/weather-scenes.md); idle elsewhere.
          The day in view is shared by My Trip and the map, for this trip only. */}
      {trip ? (
        <TripFocusProvider key={tripId}>
          <WeatherSceneProvider tripId={tripId}>{shell}</WeatherSceneProvider>
        </TripFocusProvider>
      ) : (
        shell
      )}
    </ThemeScope>
  );
}
