'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { StepKindId, TripWishes } from '@trip-organizer/shared';
import { cloud } from './cloud';
import { useParseSession } from './ParseSessionProvider';

/** Planning as a game (docs/plans/playful-planning.md): the group's hearts, as counts. */
export const wishesKey = (tripId: string) => ['trip', tripId, 'wishes'] as const;

export function useTripWishes(tripId: string, enabled = true) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: wishesKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    staleTime: 60_000,
    queryFn: () => cloud<TripWishes>('tripWishes', { tripId }, sessionToken),
  });
}

/** The answer as it will be once this heart is given or taken back. */
export function withWish(wishes: TripWishes, kind: StepKindId, on: boolean): TripWishes {
  if (wishes.mine.includes(kind) === on) return wishes;
  const mine = on ? [...wishes.mine, kind] : wishes.mine.filter((k) => k !== kind);
  const count = (wishes.hearts[kind] ?? 0) + (on ? 1 : -1);
  const { [kind]: _, ...others } = wishes.hearts;
  return {
    hearts: count > 0 ? { ...others, [kind]: count } : others,
    mine,
    // A first heart makes one member more, the last one taken back one fewer.
    people: wishes.people + (mine.length ? 1 : 0) - (wishes.mine.length ? 1 : 0),
  };
}

/** Gives or takes back a heart: at once on the screen, put right if the server says no. */
export function useSaveWish(tripId: string) {
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  return useCallback(
    async (kind: StepKindId, on: boolean) => {
      const key = wishesKey(tripId);
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<TripWishes>(key, (now) => now && withWish(now, kind, on));
      try {
        await cloud('saveWish', { tripId, kind, on }, sessionToken);
      } catch (err) {
        await queryClient.invalidateQueries({ queryKey: key });
        throw err;
      }
    },
    [queryClient, sessionToken, tripId],
  );
}
