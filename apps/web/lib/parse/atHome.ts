'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { HomeReport, HomeView } from '@trip-organizer/shared';
import { KEPT_GC_TIME } from '@/lib/offline/keep';
import { useSendOrQueue } from '@/lib/offline/outbox';
import { cloud } from './cloud';
import { useParseSession } from './ParseSessionProvider';

/** People at home (docs/plans/people-at-home.md): the member's links and journeys, theirs alone. */
export const homeKey = (tripId: string) => ['trip', tripId, 'home'] as const;

export const fetchHome = (tripId: string, sessionToken: string) =>
  cloud<HomeView>('myHome', { tripId }, sessionToken);

export function useHome(tripId: string, enabled = true) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: homeKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    queryFn: () => fetchHome(tripId, sessionToken),
    staleTime: 60_000,
    // Kept on the phone: *I've landed* is tapped where there is no signal yet.
    gcTime: KEPT_GC_TIME,
  });
}

/** What the member says about a journey, as the page will have it. */
export function withReport(
  home: HomeView,
  legId: string,
  what: HomeReport,
  at: string | null,
): HomeView {
  const field = what === 'onboard' ? 'onboardAt' : 'arrivedAt';
  return {
    ...home,
    legs: home.legs.map((leg) => (leg.id === legId ? { ...leg, [field]: at } : leg)),
  };
}

/**
 * *I'm on board*, *I've landed*, or not after all: at once on the screen, and
 * sent with the time of the tap, now or when the phone has a signal again.
 */
export function useReportLeg(tripId: string) {
  const sendOrQueue = useSendOrQueue();
  const queryClient = useQueryClient();
  return useCallback(
    async (legId: string, what: HomeReport, on: boolean) => {
      const key = homeKey(tripId);
      const at = new Date().toISOString();
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<HomeView>(
        key,
        (home) => home && withReport(home, legId, what, on ? at : null),
      );
      try {
        return await sendOrQueue('reportHomeLeg', { tripId, legId, what, on, at }, tripId);
      } catch (error) {
        await queryClient.invalidateQueries({ queryKey: key });
        throw error;
      }
    },
    [queryClient, sendOrQueue, tripId],
  );
}
