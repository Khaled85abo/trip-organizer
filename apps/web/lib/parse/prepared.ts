'use client';

import { useQuery } from '@tanstack/react-query';
import type {
  DayLine,
  GoodToKnow,
  RollCallView,
  TripBook,
  TripFootprint,
  TripTags,
  VenueRequestRow,
} from '@trip-organizer/shared';
import { KEPT_GC_TIME } from '@/lib/offline/keep';
import { cloud } from './cloud';
import { useParseSession } from './ParseSessionProvider';

/**
 * Reads for *well prepared, well kept* (docs/plans/well-prepared.md). Writes go
 * through Cloud functions.
 */

export function useFootprint(tripId: string, enabled: boolean) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: ['trip', tripId, 'footprint'],
    enabled,
    queryFn: () => cloud<TripFootprint>('tripFootprint', { tripId }, sessionToken),
  });
}

export const goodToKnowKey = (tripId: string) => ['trip', tripId, 'goodToKnow'] as const;

export const fetchGoodToKnow = (tripId: string, sessionToken: string) =>
  cloud<GoodToKnow>('goodToKnow', { tripId }, sessionToken);

/** The organizers' notes, the trip's holidays and the rates of the day: kept on the phone. */
export function useGoodToKnow(tripId: string) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: goodToKnowKey(tripId),
    enabled: Boolean(sessionToken),
    staleTime: 10 * 60_000,
    gcTime: KEPT_GC_TIME,
    queryFn: () => fetchGoodToKnow(tripId, sessionToken),
  });
}

export const venuesKey = (tripId: string) => ['trip', tripId, 'venues'] as const;

/** What venues answered. Asked again every minute while the page is open: answers come from outside. */
export function useVenueRequests(tripId: string, enabled: boolean) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: venuesKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    refetchInterval: 60_000,
    queryFn: () => cloud<VenueRequestRow[]>('venueRequests', { tripId }, sessionToken),
  });
}

export const tagsKey = (tripId: string) => ['trip', tripId, 'tags'] as const;

/** The codes on badges, wristbands and luggage tags: for organizers, who print them. */
export function useTripTags(tripId: string, enabled: boolean) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: tagsKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    queryFn: () => cloud<TripTags>('tripTags', { tripId }, sessionToken),
  });
}

export const rollCallKey = (tripId: string) => ['trip', tripId, 'rollCall'] as const;

export const fetchRollCall = (tripId: string, sessionToken: string) =>
  cloud<RollCallView>('rollCall', { tripId }, sessionToken);

/** The count, kept on the phone. While one is open the other helpers' ticks arrive every five seconds. */
export function useRollCall(tripId: string, enabled: boolean) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: rollCallKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    gcTime: KEPT_GC_TIME,
    refetchInterval: (query) => (query.state.data?.current ? 5_000 : 30_000),
    queryFn: () => fetchRollCall(tripId, sessionToken),
  });
}

export const dayLinesKey = (tripId: string) => ['trip', tripId, 'dayLines'] as const;

/** The member's own lines for the trip book. */
export function useMyDayLines(tripId: string, enabled = true) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: dayLinesKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    queryFn: async () =>
      (await cloud<{ lines: DayLine[] }>('myDayLines', { tripId }, sessionToken)).lines,
  });
}

export const bookKey = (tripId: string) => ['trip', tripId, 'book'] as const;

/** The trip book: its photos and lines from the last evening on, before that the member's own lines. */
export function useTripBook(tripId: string, enabled = true) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: bookKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    queryFn: () => cloud<TripBook>('tripBook', { tripId }, sessionToken),
  });
}
