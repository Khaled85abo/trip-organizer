'use client';

import { useQuery } from '@tanstack/react-query';
import type { Mood, TranslatableText, TripDoorView } from '@trip-organizer/shared';
import { KEPT_GC_TIME } from '@/lib/offline/keep';
import { loadParse, type Parse } from './client';
import { cloud } from './cloud';
import { useLiveInvalidation } from './liveQuery';
import { useParseSession } from './ParseSessionProvider';

/**
 * Reads for the quiet helpers (docs/plans/quiet-helpers.md). Writes go
 * through Cloud functions; the ACL decides what a query returns.
 */

// --- Not today -------------------------------------------------------------------

export interface SittingOutRow {
  id: string;
  memberId: string;
  name: string;
  activityId: string;
  title: TranslatableText;
  startAt: string;
  reason: string | null;
}

/** Who sits out what is still to come, and why: organizers only, an audited read. */
export function useSittingOut(tripId: string) {
  const { sessionToken } = useParseSession();
  const key = ['trip', tripId, 'sittingOut'] as const;
  useLiveInvalidation(
    (Parse) =>
      new Parse.Query('StepSkip').equalTo(
        'trip',
        Parse.Object.extend('Trip').createWithoutData(tripId),
      ),
    sessionToken,
    key,
    [tripId, 'StepSkip'],
  );
  return useQuery({
    queryKey: key,
    enabled: Boolean(sessionToken),
    staleTime: 60_000,
    queryFn: () => cloud<SittingOutRow[]>('sittingOut', { tripId }, sessionToken),
  });
}

// --- How are you holding up? -------------------------------------------------------

export interface MoodAskItem {
  id: string;
  askedBy: string;
  askedByName: string;
  closesAt: string;
}

export const moodKey = (tripId: string) => ['trip', tripId, 'mood'] as const;

/** The question that is open now, if any, and the member's own answer. */
export function useMood(tripId: string) {
  const { sessionToken } = useParseSession();
  const key = moodKey(tripId);
  const byTrip = (Parse: Parse) =>
    new Parse.Query('MoodAsk').equalTo(
      'trip',
      Parse.Object.extend('Trip').createWithoutData(tripId),
    );
  useLiveInvalidation(byTrip, sessionToken, key, [tripId, 'MoodAsk']);
  return useQuery({
    queryKey: key,
    enabled: Boolean(sessionToken),
    staleTime: 60_000,
    queryFn: async (): Promise<{ ask: MoodAskItem | null; answered: boolean }> => {
      const Parse = await loadParse();
      const ask = await byTrip(Parse).descending('createdAt').first({ sessionToken });
      const closesAt = ask?.get('closesAt') as Date | undefined;
      if (!ask || !closesAt || closesAt <= new Date()) return { ask: null, answered: false };
      const mine = await new Parse.Query('MoodAnswer').equalTo('ask', ask).first({ sessionToken });
      return {
        ask: {
          id: ask.id!,
          askedBy: (ask.get('askedBy') as { id: string }).id,
          askedByName: ask.get('askedByName') ?? '',
          closesAt: closesAt.toISOString(),
        },
        answered: Boolean(mine),
      };
    },
  });
}

export interface MoodReport {
  askedAt: string;
  closesAt: string;
  open: boolean;
  today: boolean;
  answered: number;
  counts: Record<Mood, number> | null;
  talk: { memberId: string; name: string }[];
}

export const moodReportKey = (tripId: string) => ['trip', tripId, 'moodReport'] as const;

/** What came back, for organizers: numbers and who wants to talk, never whose face is which. */
export function useMoodReport(tripId: string, enabled: boolean) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: moodReportKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    // Answers are private to their members, so nothing arrives live: look again each minute.
    refetchInterval: 60_000,
    queryFn: () => cloud<MoodReport | null>('moodReport', { tripId }, sessionToken),
  });
}

// --- The trip's questions ------------------------------------------------------------

export interface TripQuestionItem {
  id: string;
  question: string;
  answer: string;
  activityId: string | null;
}

export const questionsKey = (tripId: string) => ['trip', tripId, 'questions'] as const;

/** What the organizers answered for everyone, oldest first; kept live and kept offline. */
export function useTripQuestions(tripId: string, enabled = true) {
  const { sessionToken } = useParseSession();
  const key = questionsKey(tripId);
  const byTrip = (Parse: Parse) =>
    new Parse.Query('TripQuestion').equalTo(
      'trip',
      Parse.Object.extend('Trip').createWithoutData(tripId),
    );
  useLiveInvalidation(byTrip, sessionToken, key, [tripId, 'TripQuestion']);
  return useQuery({
    queryKey: key,
    enabled: enabled && Boolean(sessionToken),
    staleTime: 60_000,
    gcTime: KEPT_GC_TIME,
    queryFn: async (): Promise<TripQuestionItem[]> => {
      const Parse = await loadParse();
      const rows = await byTrip(Parse).ascending('createdAt').limit(200).find({ sessionToken });
      return rows.map((r) => ({
        id: r.id!,
        question: r.get('question') ?? '',
        answer: r.get('answer') ?? '',
        activityId: (r.get('activity') as { id: string } | undefined)?.id ?? null,
      }));
    },
  });
}

// --- The advent calendar --------------------------------------------------------------

export const doorsKey = (tripId: string) => ['trip', tripId, 'doors'] as const;

/**
 * What the organizers put behind the doors whose day has come. `daysLeft` is
 * part of the key, so a new day asks again. `edit`: every door, for organizers.
 */
export function useTripDoors(
  tripId: string,
  { daysLeft, enabled = true }: { daysLeft: number | 'edit'; enabled?: boolean },
) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: [...doorsKey(tripId), daysLeft],
    enabled: enabled && Boolean(sessionToken),
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (
        await cloud<{ daysLeft: number; doors: TripDoorView[] }>(
          'tripDoors',
          { tripId, ...(daysLeft === 'edit' ? { edit: true } : {}) },
          sessionToken,
        )
      ).doors,
  });
}
