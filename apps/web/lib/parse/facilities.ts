'use client';

import { useQuery } from '@tanstack/react-query';
import type { FacilityNeed } from '@trip-organizer/shared';
import { cloud } from './cloud';
import { useParseSession } from './ParseSessionProvider';

export interface FacilityNeedsSummary {
  needs: Record<FacilityNeed, number>;
  withNeeds: number;
  travelling: number;
}

/**
 * How many travelling members need which facilities (counts only, organizers
 * only), so the plan can point at steps that do not describe them yet.
 */
export function useFacilityNeeds(tripId: string, enabled: boolean) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: ['facilityNeeds', tripId],
    enabled: enabled && Boolean(sessionToken),
    staleTime: 60_000,
    queryFn: () => cloud<FacilityNeedsSummary>('facilityNeeds', { tripId }, sessionToken),
  });
}
