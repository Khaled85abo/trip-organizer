'use client';

import { useQuery } from '@tanstack/react-query';
import {
  MAX_SONGS_PER_TRIP,
  songOrder,
  type FileInfo,
  type ReceiptStatus,
} from '@trip-organizer/shared';
import { KEPT_GC_TIME } from '@/lib/offline/keep';
import { loadParse, type Parse } from './client';
import { useLiveInvalidation } from './liveQuery';
import { useParseSession } from './ParseSessionProvider';

/**
 * Reads for the sixth set (docs/plans/in-good-company.md). Writes go through
 * Cloud functions; the ACL decides what a query returns.
 */

const byTrip = (Parse: Parse, className: string, tripId: string) =>
  new Parse.Query(className).equalTo('trip', Parse.Object.extend('Trip').createWithoutData(tripId));

// --- The trip's soundtrack ---------------------------------------------------------------

export interface SongItem {
  id: string;
  memberId: string;
  title: string;
  artist: string | null;
  note: string | null;
  /** The ids of the members who said *me too*. */
  hearts: string[];
  createdAt: string;
}

export const songsKey = (tripId: string) => ['trip', tripId, 'songs'] as const;

/** The trip's songs, the most loved first; kept live and kept on the phone. */
export function useSongs(tripId: string, enabled = true) {
  const { sessionToken } = useParseSession();
  useLiveInvalidation((Parse) => byTrip(Parse, 'Song', tripId), sessionToken, songsKey(tripId), [
    tripId,
    'Song',
  ]);
  return useQuery({
    queryKey: songsKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    staleTime: 60_000,
    gcTime: KEPT_GC_TIME,
    queryFn: async (): Promise<SongItem[]> => {
      const Parse = await loadParse();
      const rows = await byTrip(Parse, 'Song', tripId)
        .limit(MAX_SONGS_PER_TRIP)
        .find({ sessionToken });
      return songOrder(
        rows.map((r) => ({
          id: r.id!,
          memberId: (r.get('tripMember') as { id: string }).id,
          title: r.get('title') ?? '',
          artist: r.get('artist') ?? null,
          note: r.get('note') ?? null,
          hearts: (r.get('hearts') as string[] | undefined) ?? [],
          createdAt: (r.createdAt ?? new Date()).toISOString(),
        })),
      );
    },
  });
}

// --- Receipts the organizers pay back ------------------------------------------------------

export interface ReceiptItem {
  id: string;
  memberId: string;
  number: number;
  amount: number;
  currency: string;
  what: string;
  /** The day on the receipt, `YYYY-MM-DD`. */
  day: string;
  note: string | null;
  status: ReceiptStatus;
  /** Why it was declined. */
  reason: string | null;
  file: FileInfo | null;
}

export const receiptsKey = (tripId: string) => ['trip', tripId, 'receipts'] as const;

/**
 * The receipts the member may see, the newest first: their own, and for
 * organizers everybody's. Not kept on the phone: money is nobody else's to
 * find there.
 */
export function useReceipts(tripId: string) {
  const { sessionToken } = useParseSession();
  useLiveInvalidation(
    (Parse) => byTrip(Parse, 'Receipt', tripId),
    sessionToken,
    receiptsKey(tripId),
    [tripId, 'Receipt'],
  );
  return useQuery({
    queryKey: receiptsKey(tripId),
    enabled: Boolean(sessionToken),
    queryFn: async (): Promise<ReceiptItem[]> => {
      const Parse = await loadParse();
      const rows = await byTrip(Parse, 'Receipt', tripId)
        .descending('number')
        .limit(10_000)
        .find({ sessionToken });
      return rows.map((r) => ({
        id: r.id!,
        memberId: (r.get('tripMember') as { id: string }).id,
        number: r.get('number'),
        amount: r.get('amount'),
        currency: r.get('currency'),
        what: r.get('what'),
        day: r.get('day'),
        note: r.get('note') ?? null,
        status: r.get('status'),
        reason: r.get('reason') ?? null,
        file: r.get('fileInfo') ?? null,
      }));
    },
  });
}
