'use client';

import { useQuery } from '@tanstack/react-query';
import type { EarlierMenu, EarlierPartner, StepNote } from '@trip-organizer/shared';
import { cloud } from './cloud';
import { useParseSession } from './ParseSessionProvider';

/**
 * What the organizer's earlier trips remember (docs/plans/close-at-hand.md,
 * section 6). Asked for by organizers only; the server answers nobody else.
 */
export const earlierPartnersKey = (tripId: string) => ['trip', tripId, 'earlierPartners'] as const;
export const stepNotesKey = (tripId: string) => ['trip', tripId, 'stepNotes'] as const;

function useEarlier<T>(name: string, queryKey: readonly string[], tripId: string, enabled = true) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey,
    enabled: enabled && Boolean(sessionToken),
    // It is about trips that are over: it hardly changes while one plans.
    staleTime: 5 * 60_000,
    queryFn: () => cloud<T>(name, { tripId }, sessionToken),
  });
}

export const useEarlierPartners = (tripId: string) =>
  useEarlier<EarlierPartner[]>('partnersFromBefore', earlierPartnersKey(tripId), tripId);

export const useEarlierMenus = (tripId: string, enabled: boolean) =>
  useEarlier<EarlierMenu[]>('menusFromBefore', ['trip', tripId, 'earlierMenus'], tripId, enabled);

/** The notes for next time: this trip's own and those of the other trips one organizes. */
export const useStepNotes = (tripId: string, enabled = true) =>
  useEarlier<StepNote[]>('notesFromBefore', stepNotesKey(tripId), tripId, enabled);
