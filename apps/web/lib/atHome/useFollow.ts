'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { FollowView } from '@trip-organizer/shared';
import { cloud } from '@/lib/parse/cloud';

const POLL_MS = 60_000;

const never = () => () => undefined;
const phoneZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** The reader's time zone; null on the server, which cannot know it. */
export const useReaderZone = (): string | null =>
  useSyncExternalStore(never, phoneZone, () => null);

/**
 * The page's journeys, asked for again every minute while it is looked at, and
 * at once when somebody comes back to it. Without a connection the last answer
 * stays, with the time it is from; an ended link stops it.
 */
export function useFollow(
  token: string,
  initial: FollowView | null,
  /** Nothing more to ask: the link ended, or the guide shows a moment that stands still. */
  { ended = false, still = false } = {},
) {
  const [view, setView] = useState(initial);
  const [gone, setGone] = useState(ended);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (gone || still) return;
    let stop = false;
    const ask = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await cloud<FollowView>('followView', { token });
        if (stop) return;
        setView(next);
        setOffline(false);
      } catch (error) {
        if (stop) return;
        if ((error as { message?: string })?.message === 'LINK_INVALID') setGone(true);
        else setOffline(true);
      }
    };
    // The page came with an answer, unless the server was away.
    if (!initial) void ask();
    const timer = window.setInterval(() => void ask(), POLL_MS);
    const back = () => void ask();
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    return () => {
      stop = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('online', back);
    };
  }, [token, gone, still, initial]);
  return { view, gone, offline };
}
