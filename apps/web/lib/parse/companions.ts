'use client';

import { useQuery } from '@tanstack/react-query';
import type { TranslatableText } from '@trip-organizer/shared';
import { KEPT_GC_TIME } from '@/lib/offline/keep';
import { loadParse, type Parse } from './client';
import { cloud } from './cloud';
import { useLiveInvalidation } from './liveQuery';
import { none, useIsPreviewing } from '@/lib/preview/preview';
import { useParseSession } from './ParseSessionProvider';

/**
 * Reads for the day's companions (docs/plans/day-companions.md). Writes go
 * through Cloud functions (`useCloud`); the ACL decides what a query returns.
 */

export interface MealCheckRow {
  id: string;
  activityId: string;
  memberId: string;
  ok: boolean;
  note: string | null;
  at: string;
}

export const mealChecksKey = (tripId: string) => ['trip', tripId, 'mealChecks'] as const;

/**
 * Every member's meal checks for organizers (the dashboard): through the
 * audited `mealCheckReport`, every row. Members read their own with `useMealChecks`.
 */
export function useMealCheckReport(tripId: string) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: [...mealChecksKey(tripId), 'report'],
    enabled: Boolean(sessionToken),
    staleTime: 60_000,
    queryFn: () => cloud<MealCheckRow[]>('mealCheckReport', { tripId }, sessionToken),
  });
}

/** The member's own meal checks (one per meal). */
export function useMealChecks(tripId: string, enabled = true) {
  const previewing = useIsPreviewing();
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: mealChecksKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    staleTime: 60_000,
    queryFn: async (): Promise<MealCheckRow[]> => {
      const Parse = await loadParse();
      const trip = Parse.Object.extend('Trip').createWithoutData(tripId);
      const rows = await new Parse.Query('MealCheck')
        .equalTo('trip', trip)
        .limit(5000)
        .find({ sessionToken });
      return rows.map((r) => ({
        id: r.id!,
        activityId: (r.get('activity') as { id: string }).id,
        memberId: (r.get('tripMember') as { id: string }).id,
        ok: Boolean(r.get('ok')),
        note: (r.get('note') as string | undefined) ?? null,
        at: (r.get('at') as Date).toISOString(),
      }));
    },
    ...(previewing ? { select: none<MealCheckRow> } : {}),
  });
}

export interface SharedPackingItem {
  id: string;
  title: string;
  claimedBy: string | null;
  claimedName: string | null;
}

export const packingItemsKey = (tripId: string) => ['trip', tripId, 'packingItems'] as const;

/** What the group brings once (docs/plans/day-companions.md, section 5), kept live. */
export function usePackingItems(tripId: string) {
  const { sessionToken } = useParseSession();
  const key = packingItemsKey(tripId);
  const byTrip = (Parse: Parse) =>
    new Parse.Query('PackingItem').equalTo(
      'trip',
      Parse.Object.extend('Trip').createWithoutData(tripId),
    );
  useLiveInvalidation(byTrip, sessionToken, key, [tripId, 'PackingItem']);
  return useQuery({
    queryKey: key,
    enabled: Boolean(sessionToken),
    gcTime: KEPT_GC_TIME,
    queryFn: async (): Promise<SharedPackingItem[]> => {
      const Parse = await loadParse();
      const rows = await byTrip(Parse).ascending('createdAt').limit(100).find({ sessionToken });
      return rows.map((r) => ({
        id: r.id!,
        title: r.get('title') ?? '',
        claimedBy: (r.get('claimedBy') as { id: string } | undefined)?.id ?? null,
        claimedName: r.get('claimedName') ?? null,
      }));
    },
  });
}

export interface SafetyCheckItem {
  id: string;
  startedBy: string;
  startedByName: string;
  message: string | null;
  status: 'open' | 'closed';
  createdAt: string;
}

export interface SafetyAnswerItem {
  id: string;
  checkId: string;
  memberId: string;
  answer: 'safe' | 'help';
}

export const safetyKey = (tripId: string) => ['trip', tripId, 'safety'] as const;

/**
 * The trip's open safety check, if any, and the answers the caller may read
 * (their own; every member's for organizers and guides), kept live so a
 * check reaches every open phone within seconds (docs/plans/day-companions.md, 6).
 */
export function useSafety(tripId: string) {
  const { sessionToken } = useParseSession();
  const key = safetyKey(tripId);
  const byTrip = (className: string) => (Parse: Parse) =>
    new Parse.Query(className).equalTo(
      'trip',
      Parse.Object.extend('Trip').createWithoutData(tripId),
    );
  useLiveInvalidation(byTrip('SafetyCheck'), sessionToken, key, [tripId, 'SafetyCheck']);
  useLiveInvalidation(byTrip('SafetyAnswer'), sessionToken, key, [tripId, 'SafetyAnswer']);
  return useQuery({
    queryKey: key,
    enabled: Boolean(sessionToken),
    queryFn: async () => {
      const Parse = await loadParse();
      const checks = await byTrip('SafetyCheck')(Parse)
        .equalTo('status', 'open')
        .descending('createdAt')
        .limit(1)
        .find({ sessionToken });
      const check = checks[0];
      const answers = check
        ? await byTrip('SafetyAnswer')(Parse)
            .equalTo('check', check)
            .limit(1000)
            .find({ sessionToken })
        : [];
      return {
        open: check
          ? ({
              id: check.id!,
              startedBy: (check.get('startedBy') as { id: string }).id,
              startedByName: check.get('startedByName') ?? '',
              message: check.get('message') ?? null,
              status: check.get('status'),
              createdAt: check.createdAt!.toISOString(),
            } satisfies SafetyCheckItem)
          : null,
        answers: answers.map((a): SafetyAnswerItem => ({
          id: a.id!,
          checkId: (a.get('check') as { id: string }).id,
          memberId: (a.get('tripMember') as { id: string }).id,
          answer: a.get('answer'),
        })),
      };
    },
  });
}

export interface PassportStampItem {
  id: string;
  tripId: string;
  activityId: string;
  art: string;
  title: TranslatableText;
  tripTitle: TranslatableText;
  place: string | null;
  country: string | null;
  destination: string | null;
  rare: 'aurora' | 'first' | null;
  at: string;
}

export const passportKey = ['passport'] as const;

/**
 * The member's passport stamps across every trip (docs/plans/day-companions.md,
 * section 8). The ACL names the user alone, so this is theirs and nobody else's.
 */
export function usePassportStamps(enabled = true) {
  const previewing = useIsPreviewing();
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: passportKey,
    enabled: enabled && Boolean(sessionToken),
    staleTime: 60_000,
    gcTime: KEPT_GC_TIME,
    queryFn: async (): Promise<PassportStampItem[]> => {
      const Parse = await loadParse();
      const rows = await new Parse.Query('PassportStamp')
        .descending('at')
        .limit(5000)
        .find({ sessionToken });
      return rows.map((r) => ({
        id: r.id!,
        tripId: (r.get('trip') as { id: string }).id,
        activityId: (r.get('activity') as { id: string }).id,
        art: r.get('art'),
        title: r.get('title'),
        tripTitle: r.get('tripTitle'),
        place: r.get('place') ?? null,
        country: r.get('country') ?? null,
        destination: r.get('destination') ?? null,
        rare: r.get('rare') ?? null,
        at: (r.get('at') as Date).toISOString(),
      }));
    },
    ...(previewing ? { select: none<PassportStampItem> } : {}),
  });
}

export interface MyPostcard {
  id: string;
  activityId: string;
  message: string;
  city: string;
  date: string;
  kept: boolean;
  expiresAt: string;
}

export const postcardsKey = ['postcards'] as const;

/** The postcards the member sent (docs/plans/day-companions.md, section 9): theirs alone. */
export function useMyPostcards(tripId: string) {
  const previewing = useIsPreviewing();
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: [...postcardsKey, tripId],
    enabled: Boolean(sessionToken),
    queryFn: async (): Promise<MyPostcard[]> => {
      const Parse = await loadParse();
      const rows = await new Parse.Query('Postcard')
        .equalTo('trip', Parse.Object.extend('Trip').createWithoutData(tripId))
        .descending('createdAt')
        .limit(200)
        .find({ sessionToken });
      return rows.map((r) => ({
        id: r.id!,
        activityId: (r.get('activity') as { id: string }).id,
        message: r.get('message') ?? '',
        city: r.get('city') ?? '',
        date: r.get('date') ?? '',
        kept: Boolean(r.get('kept')),
        expiresAt: (r.get('expiresAt') as Date).toISOString(),
      }));
    },
    ...(previewing ? { select: none<MyPostcard> } : {}),
  });
}
