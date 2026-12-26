'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  NotificationChannel,
  NotificationPrefs,
  QuietHours,
  SwitchableGroup,
} from '@trip-organizer/shared';
import { saveMyAccount } from '@/lib/parse/account';
import { loadParse } from '@/lib/parse/client';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';

/**
 * The member's notification settings (docs/plans/web-push.md, section 3.4),
 * kept on their own `_User.prefs` beside the colour mode and motion. Each
 * change is shown at once and saved in order, from the latest settings, so two
 * quick taps never undo each other; after a refused save the stored ones return.
 */
export const notificationPrefsKey = (userId: string) => ['notificationPrefs', userId] as const;

const PREF_KEYS = ['emailNotifications', 'notify', 'quietHours'] as const;

export function withChannel(
  prefs: NotificationPrefs,
  group: SwitchableGroup,
  channel: NotificationChannel,
  on: boolean,
): NotificationPrefs {
  return {
    ...prefs,
    notify: { ...prefs.notify, [group]: { ...prefs.notify?.[group], [channel]: on } },
  };
}

export function useNotificationPrefs() {
  const session = useParseSession();
  const queryClient = useQueryClient();
  const key = notificationPrefsKey(session.userId);

  const query = useQuery({
    queryKey: key,
    queryFn: async (): Promise<NotificationPrefs> => {
      const Parse = await loadParse();
      const user = await Parse.User.me(session.sessionToken);
      const prefs = (user.get('prefs') ?? {}) as Record<string, unknown>;
      return Object.fromEntries(
        PREF_KEYS.filter((k) => prefs[k] !== undefined).map((k) => [k, prefs[k]]),
      ) as NotificationPrefs;
    },
    // What is on screen is the latest choice; a refetch must not replace it mid-save.
    refetchOnWindowFocus: false,
  });

  const mutationKey = ['saveNotificationPrefs', session.userId];
  const mutation = useMutation({
    mutationKey,
    scope: { id: `notificationPrefs:${session.userId}` },
    mutationFn: async (next: NotificationPrefs) => {
      // The whole of `prefs` is written: the colour mode and motion stay as stored.
      const Parse = await loadParse();
      const user = await Parse.User.me(session.sessionToken);
      await saveMyAccount(session, {
        prefs: { ...((user.get('prefs') as object | undefined) ?? {}), ...next },
      });
    },
    // After a refused save, what is stored wins, once no other save is waiting:
    // a refetch between queued saves would show neither and undo the next.
    onSettled: async (_data, error) => {
      if (error && queryClient.isMutating({ mutationKey }) <= 1)
        await queryClient.invalidateQueries({ queryKey: key });
    },
  });

  /**
   * Shown at once, from the settings as they are now on screen (a second tap
   * builds on the first), then saved in order.
   */
  const change = (update: (prefs: NotificationPrefs) => NotificationPrefs) => {
    const next = update(queryClient.getQueryData<NotificationPrefs>(key) ?? query.data ?? {});
    void queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData(key, next);
    mutation.mutate(next);
  };
  return {
    prefs: query.data,
    failed: mutation.isError,
    setEmail: (on: boolean) => change((p) => ({ ...p, emailNotifications: on })),
    setChannel: (group: SwitchableGroup, channel: NotificationChannel, on: boolean) =>
      change((p) => withChannel(p, group, channel, on)),
    setQuietHours: (quietHours: QuietHours) => change((p) => ({ ...p, quietHours })),
  };
}

export type NotificationPrefsControl = ReturnType<typeof useNotificationPrefs>;
