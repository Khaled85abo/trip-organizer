'use client';

import { QueryClient, QueryClientProvider, useIsFetching } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import type { ModePreference } from '@trip-organizer/shared';
import { AppearanceProvider } from '@/lib/appearance/AppearanceProvider';
import { publicEnv } from '@/lib/env';
import { installReplay, type Replay } from '@/lib/guide/replay';
import { MotionProvider } from '@/lib/motion/MotionProvider';
import { PlaceProvider } from '@/lib/navigation/place';
import { ParseSessionProvider } from '@/lib/parse/ParseSessionProvider';

/**
 * What a signed-in member's layout gives a trip's screens, for a live screen
 * of the guide (docs/plans/guide-live-screens.md, 2.2): a made-up session and
 * a query client that loads the recorded answers, keeps nothing and never
 * loads again. Movement is off.
 */
export function ReplayProvider({
  replay,
  userId,
  path,
  mode,
  children,
}: {
  replay: Replay;
  userId: string;
  path: string;
  mode: ModePreference;
  children: ReactNode;
}) {
  // Before the screens inside render and ask for anything.
  const [client] = useState(() => {
    if (typeof window !== 'undefined') installReplay(window, publicEnv.parseServerUrl, replay);
    return new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: Infinity,
          retry: false,
          refetchOnWindowFocus: false,
          refetchOnReconnect: false,
          networkMode: 'always',
        },
        mutations: { retry: false, networkMode: 'always' },
      },
    });
  });
  useLayoutEffect(() => {
    document.documentElement.dataset.motion = 'reduce';
  }, []);

  return (
    <AppearanceProvider initialMode={mode} initialMotion="reduce">
      <MotionProvider>
        <ParseSessionProvider session={{ sessionToken: 'guide', userId }}>
          <QueryClientProvider client={client}>
            <PlaceProvider path={path}>{children}</PlaceProvider>
            <SayWhenReady />
          </QueryClientProvider>
        </ParseSessionProvider>
      </MotionProvider>
    </AppearanceProvider>
  );
}

/** How long nothing may load before the screen counts as finished: one answer can lead to the next question. */
const QUIET_MS = 120;

/** Tells the guide's page that the screen shows what it should (components/guide/LiveScreen.tsx). */
function SayWhenReady() {
  const loading = useIsFetching() > 0;
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    const handle = window.setTimeout(() => {
      void document.fonts.ready.then(() => {
        if (cancelled) return;
        document.documentElement.dataset.guideScreen = 'ready';
        if (window.parent !== window)
          window.parent.postMessage({ guideScreen: 'ready' }, window.location.origin);
      });
    }, QUIET_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [loading]);
  return null;
}
