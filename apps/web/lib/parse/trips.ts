'use client';

import { useQuery } from '@tanstack/react-query';
import {
  type ModePreference,
  type TranslatableText,
  type TripMemberRole,
  type TripStatus,
} from '@trip-organizer/shared';
import { loadParse } from './client';
import { cloud } from './cloud';
import { KEPT_GC_TIME } from '@/lib/offline/keep';
import { useLiveInvalidation } from './liveQuery';
import { useParseSession, type ParseSession } from './ParseSessionProvider';

export interface TripSummary {
  id: string;
  title: TranslatableText;
  startDate: string;
  endDate: string;
  timeZone: string;
  themeId: string;
  mode: ModePreference;
  emoji?: string;
  /** Where it goes, as the organizer typed it: searched on the trip list. */
  destination?: string;
  status: TripStatus;
  role: TripMemberRole;
  /** An organizer gave it a cover photo: its card shows it. */
  cover?: boolean;
  /** Its weather scene set: without a cover photo, its card shows the city as painted there. */
  sceneSetId?: string;
}

export const myTripsKey = ['trips', 'mine'] as const;

/** The trips the signed-in user takes part in, soonest first. ACLs decide what comes back. */
export async function fetchMyTrips({ sessionToken, userId }: ParseSession): Promise<TripSummary[]> {
  const Parse = await loadParse();
  const query = new Parse.Query('TripMember');
  query.equalTo('user', Parse.User.createWithoutData(userId));
  query.include('trip');
  query.limit(200);
  const rows = await query.find({ sessionToken });
  return rows
    .map((row): TripSummary | null => {
      const trip = row.get('trip') as InstanceType<typeof Parse.Object> | undefined;
      if (!trip?.id || !trip.get('title')) return null;
      const theme = (trip.get('theme') ?? {}) as { id?: string; mode?: ModePreference };
      const destination = (trip.get('destination') as { name?: string } | undefined)?.name;
      const sceneSetId = (trip.get('sceneSet') as { id?: string } | undefined)?.id;
      return {
        id: trip.id,
        title: trip.get('title') as TranslatableText,
        startDate: (trip.get('startDate') as Date).toISOString(),
        endDate: (trip.get('endDate') as Date).toISOString(),
        timeZone: trip.get('timeZone') as string,
        themeId: theme.id ?? 'home',
        mode: theme.mode ?? 'auto',
        ...(trip.get('emoji') ? { emoji: trip.get('emoji') as string } : {}),
        ...(destination ? { destination } : {}),
        status: trip.get('status') as TripStatus,
        role: row.get('role') as TripMemberRole,
        ...(trip.get('coverInfo') ? { cover: true } : {}),
        ...(sceneSetId ? { sceneSetId } : {}),
      };
    })
    .filter((t): t is TripSummary => t !== null)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function useMyTrips() {
  const session = useParseSession();
  // Live updates: a new membership, or a change to one, refreshes the list.
  useLiveInvalidation(
    (Parse) =>
      new Parse.Query('TripMember').equalTo('user', Parse.User.createWithoutData(session.userId)),
    session.sessionToken,
    myTripsKey,
    [session.userId],
  );
  return useQuery({
    queryKey: myTripsKey,
    queryFn: () => fetchMyTrips(session),
    gcTime: KEPT_GC_TIME,
  });
}

export interface MyAccess {
  canStartTrips: boolean;
  isAdmin: boolean;
}

/**
 * What the signed-in user may do beyond their trips, as the server decides
 * (docs/plans/security-review.md, S11): start a trip (the organizers an
 * administrator lists), manage that list (administrators). `undefined` while
 * it loads. The server refuses everyone else; this only decides what to offer.
 * Pass `enabled: false` where the answer is not needed (inside a trip).
 */
export function useMyAccess(enabled = true): MyAccess | undefined {
  const session = useParseSession();
  const { data } = useQuery({
    queryKey: ['access', session.userId],
    queryFn: () => cloud<MyAccess>('myAccess', {}, session.sessionToken),
    enabled,
    staleTime: 5 * 60_000,
  });
  return data;
}

/** Whether the signed-in user may start a trip; `undefined` while that loads. */
export function useCanStartTrips(enabled = true): boolean | undefined {
  return useMyAccess(enabled)?.canStartTrips;
}
