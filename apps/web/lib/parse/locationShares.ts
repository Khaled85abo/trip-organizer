'use client';

import { useQuery } from '@tanstack/react-query';
import type { LocationAudience } from '@trip-organizer/shared';
import { loadParse, type Parse } from './client';
import { useLiveInvalidation } from './liveQuery';
import { none, usePreview } from '@/lib/preview/preview';
import { useParseSession } from './ParseSessionProvider';

/**
 * Shared locations (docs/04-features.md#sharing-a-location). The ACL decides
 * what comes back: the member's own share, and the shares others opened to
 * them (as a guide, as one of everyone, or by name). LiveQuery moves them on
 * the map as they change.
 */
type PObject = InstanceType<Parse['Object']>;

export interface LocationShareItem {
  id: string;
  memberId: string;
  name: string;
  audience: LocationAudience;
  location: { lat: number; lng: number; accuracy?: number; at: string };
  sharingUntil: string;
}

export const locationSharesKey = (tripId: string) => ['trip', tripId, 'locationShares'] as const;

/** Organizers see every share, a member only those meant for them: a member's preview shows none (lib/preview). */
export function useLocationShares(
  tripId: string,
  { asMyself = false }: { asMyself?: boolean } = {},
) {
  const hidden = usePreview(asMyself ? null : tripId)?.kind === 'member';
  const { sessionToken } = useParseSession();
  const key = locationSharesKey(tripId);
  const byTrip = (Parse: Parse) =>
    new Parse.Query('LocationShare').equalTo(
      'trip',
      Parse.Object.extend('Trip').createWithoutData(tripId),
    );
  useLiveInvalidation(byTrip, sessionToken, key, [tripId, 'LocationShare']);
  return useQuery({
    queryKey: key,
    enabled: Boolean(sessionToken),
    // "2 min ago" and the end of sharing move on even when nobody does.
    refetchInterval: 60_000,
    queryFn: async (): Promise<LocationShareItem[]> => {
      const Parse = await loadParse();
      const rows = await byTrip(Parse).limit(500).find({ sessionToken });
      return rows.map((r) => ({
        id: r.id!,
        memberId: (r.get('tripMember') as PObject).id!,
        name: r.get('name') ?? '',
        audience: r.get('audience'),
        location: r.get('location'),
        sharingUntil: (r.get('sharingUntil') as Date).toISOString(),
      }));
    },
    ...(hidden ? { select: none<LocationShareItem> } : {}),
  });
}

/** Whether a share is still on. */
export function isLive(share: LocationShareItem, now: Date = new Date()): boolean {
  return Date.parse(share.sharingUntil) > now.getTime();
}
