'use client';

import { useQuery } from '@tanstack/react-query';
import type { HelpKind, HelpStatus } from '@trip-organizer/shared';
import { loadParse, type Parse } from './client';
import { useLiveInvalidation } from './liveQuery';
import { none, usePreview } from '@/lib/preview/preview';
import { useParseSession } from './ParseSessionProvider';

/**
 * Help requests (docs/04-features.md#help-and-location-sharing). The ACL
 * decides what comes back: a member gets their own; organizers and group
 * guides get every request on the trip. LiveQuery moves a shared location on
 * the guide's map as it changes.
 */
type PObject = InstanceType<Parse['Object']>;

export interface HelpItem {
  id: string;
  memberId: string;
  name: string;
  kind: HelpKind;
  status: HelpStatus;
  activityId: string | null;
  message: string | null;
  phone: string | null;
  location: { lat: number; lng: number; accuracy?: number; at: string } | null;
  sharingUntil: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export const helpKey = (tripId: string) => ['trip', tripId, 'help'] as const;

const id = (p: unknown) => (p as PObject | undefined)?.id ?? null;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : null);

/** A member sees their own requests only, so a preview shows none (lib/preview). */
export function useHelpRequests(tripId: string, { asMyself = false }: { asMyself?: boolean } = {}) {
  const hidden = usePreview(asMyself ? null : tripId)?.kind === 'member';
  const { sessionToken } = useParseSession();
  const key = helpKey(tripId);
  const byTrip = (Parse: Parse) =>
    new Parse.Query('HelpRequest').equalTo(
      'trip',
      Parse.Object.extend('Trip').createWithoutData(tripId),
    );
  useLiveInvalidation(byTrip, sessionToken, key, [tripId, 'HelpRequest']);
  return useQuery({
    queryKey: key,
    // Locations age while nobody moves: refresh "2 min ago" and expiry now and then.
    refetchInterval: 60_000,
    queryFn: async (): Promise<HelpItem[]> => {
      const Parse = await loadParse();
      const rows = await byTrip(Parse).descending('createdAt').limit(200).find({ sessionToken });
      return rows.map((r) => ({
        id: r.id!,
        memberId: id(r.get('tripMember'))!,
        name: r.get('name') ?? '',
        kind: r.get('kind'),
        status: r.get('status'),
        activityId: id(r.get('activity')),
        message: r.get('message') ?? null,
        phone: r.get('phone') ?? null,
        location: r.get('location') ?? null,
        sharingUntil: iso(r.get('sharingUntil')),
        createdAt: (r.createdAt ?? new Date()).toISOString(),
        resolvedAt: iso(r.get('resolvedAt')),
      }));
    },
    ...(hidden ? { select: none<HelpItem> } : {}),
  });
}

/** Whether a request shows a live location right now. */
export function isSharing(item: HelpItem, now: Date = new Date()): boolean {
  return Boolean(
    item.status === 'open' &&
    item.location &&
    item.sharingUntil &&
    Date.parse(item.sharingUntil) > now.getTime(),
  );
}

/** Google Maps directions to a point; opens the maps app on phones. */
export function directionsUrl(geo: { lat: number; lng: number }): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${geo.lat.toFixed(6)},${geo.lng.toFixed(6)}`;
}
