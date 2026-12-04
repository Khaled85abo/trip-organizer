'use client';

import { useQuery } from '@tanstack/react-query';
import { loadParse } from './client';
import { useLiveInvalidation } from './liveQuery';
import { useParseSession } from './ParseSessionProvider';

export interface NotificationItem {
  id: string;
  kind: string;
  payload: Record<string, string | number>;
  tripId: string | null;
  readAt: string | null;
  createdAt: string;
}

export const notificationsKey = ['notifications'] as const;

/** The member's latest notifications, delivered live (docs/06-architecture.md#notifications). */
export function useNotifications() {
  const session = useParseSession();
  useLiveInvalidation(
    (Parse) =>
      new Parse.Query('Notification').equalTo('user', Parse.User.createWithoutData(session.userId)),
    session.sessionToken,
    notificationsKey,
    [session.userId],
  );
  return useQuery({
    queryKey: notificationsKey,
    queryFn: async (): Promise<NotificationItem[]> => {
      const Parse = await loadParse();
      const rows = await new Parse.Query('Notification')
        .equalTo('user', Parse.User.createWithoutData(session.userId))
        .descending('createdAt')
        .limit(30)
        .find({ sessionToken: session.sessionToken });
      return rows.map((n) => ({
        id: n.id!,
        kind: n.get('kind'),
        payload: n.get('payload') ?? {},
        tripId: (n.get('trip') as { id?: string } | undefined)?.id ?? null,
        readAt: (n.get('readAt') as Date | undefined)?.toISOString() ?? null,
        createdAt: n.createdAt!.toISOString(),
      }));
    },
  });
}
