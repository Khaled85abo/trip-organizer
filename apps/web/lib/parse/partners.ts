'use client';

import { useQuery } from '@tanstack/react-query';
import type { AvailablePartnerScope, Language, PartnerType } from '@trip-organizer/shared';
import type { ArtKind } from '@/components/art/kinds';
import { loadParse } from './client';
import { cloud } from './cloud';
import { useParseSession } from './ParseSessionProvider';

/** Each kind of partner drawn like the activity it serves. */
export const partnerArt: Record<PartnerType, ArtKind> = {
  restaurant: 'meal',
  transport: 'bus',
  spa: 'ticket',
  hotel: 'store',
  guide: 'pin',
  other: 'sparkles',
};

export interface PartnerRow {
  id: string;
  name: string;
  type: PartnerType;
  contact: { name?: string; email?: string; phone?: string };
  locale: Language;
}

export interface LinkRow {
  id: string;
  partnerId: string;
  activityIds: string[];
  scopes: AvailablePartnerScope[];
  expiresAt: string;
  revokedAt: string | null;
  lastViewedAt: string | null;
  viewCount: number;
  hasPin: boolean;
  locked: boolean;
}

export const partnersKey = (tripId: string) => ['trip', tripId, 'partners'] as const;
export const partnerLinksKey = (tripId: string) => ['trip', tripId, 'partnerLinks'] as const;

/** The trip's partners, for its organizers. */
export function usePartners(tripId: string) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: partnersKey(tripId),
    queryFn: async (): Promise<PartnerRow[]> => {
      const Parse = await loadParse();
      const rows = await new Parse.Query('Partner')
        .equalTo('trip', Parse.Object.extend('Trip').createWithoutData(tripId))
        .ascending('name')
        .find({ sessionToken });
      return rows.map((p) => ({
        id: p.id!,
        name: p.get('name'),
        type: p.get('type'),
        contact: p.get('contact') ?? {},
        locale: p.get('locale') ?? 'sv',
      }));
    },
  });
}

/** Their links, without the tokens: those are shown once and kept by nobody. */
export function usePartnerLinks(tripId: string) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: partnerLinksKey(tripId),
    queryFn: () => cloud<LinkRow[]>('listPartnerLinks', { tripId }, sessionToken),
  });
}
