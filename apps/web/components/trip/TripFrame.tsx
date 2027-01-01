import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import {
  isGuideRole,
  isOrganizerRole,
  isThemeId,
  type ModePreference,
  type ThemeId,
} from '@trip-organizer/shared';
import { SharingKeeper } from '@/components/help/Help';
import { AppShell } from '@/components/layout/AppShell';
import { LocationShareKeeper } from '@/components/location/LocationSharing';
import { PreviewGate } from '@/components/preview/PreviewGate';
import { SafetyPrompt } from '@/components/safety/SafetyPrompt';
import { TripBackdropSwitch, TripHeaderSwitch } from '@/components/weather/TripChrome';
import { WeatherSceneProvider } from '@/components/weather/WeatherSceneProvider';
import type { MembershipRecord, TripRecord } from '@/lib/parse/server';
import { ThemeScope } from '@/lib/theme/ThemeScope';
import { TripFocusProvider } from '@/lib/trip/focus';
import { TripCover } from './TripCover';
import { TripHeader } from './TripHeader';

/**
 * Inside a trip, the whole screen takes the trip's theme: colours, fonts,
 * scenery, ambient layer and motion personality (ADR-0003). Organizers see
 * the planning tab and tools; the server decides, the tabs only reflect it.
 * The top of the screen is the trip's cover photo, set by an organizer; a
 * trip without one shows only its theme's sky, never generated scenery.
 *
 * It reads nothing itself: the trip's layout gives it the signed-in member's
 * trip, and the guide's live screens (docs/plans/guide-live-screens.md) a
 * recorded one, so the guide shows the frame the app has.
 */
export async function TripFrame({
  tripId,
  trip,
  role,
  user,
  mode,
  previewTheme = null,
  children,
}: {
  tripId: string;
  /** Null when the trip is gone or closed to the member: the app's own frame. */
  trip: TripRecord | null;
  role: MembershipRecord['role'] | null;
  user: { name: string; email: string | null };
  mode: ModePreference;
  previewTheme?: ThemeId | null;
  children: ReactNode;
}) {
  const t = await getTranslations('trip');
  const themeId: ThemeId = trip && isThemeId(trip.theme.id) ? trip.theme.id : 'home';

  const shell = (
    <AppShell
      userName={user.name}
      userEmail={user.email}
      previewTheme={previewTheme}
      themeId={themeId}
      nav={
        trip
          ? {
              kind: 'trip',
              tripId,
              organizer: Boolean(role && isOrganizerRole(role)),
              guide: Boolean(role && isGuideRole(role)),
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
      {trip ? <PreviewGate tripId={tripId}>{children}</PreviewGate> : children}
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
