'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import type { ModePreference } from '@trip-organizer/shared';
import { MapSourcesProvider } from '@/components/map/mapSources';
import { AppearanceProvider } from '@/lib/appearance/AppearanceProvider';
import { publicEnv } from '@/lib/env';
import { installDevice, type GuideDevice } from '@/lib/guide/device';
import { installReplay, KEPT_MAP, type Replay } from '@/lib/guide/replay';
import { measureParts, openScene, scrollScene, type Scene } from '@/lib/guide/scene';
import { MotionProvider } from '@/lib/motion/MotionProvider';
import { PlaceProvider } from '@/lib/navigation/place';
import { ParseSessionProvider } from '@/lib/parse/ParseSessionProvider';

/**
 * What a signed-in member's layout gives the app's screens, for a live screen
 * of the guide (docs/plans/guide-live-screens.md, 2.2): a made-up session and
 * a query client that loads the recorded answers, keeps nothing and never
 * loads again. Movement is off. The screen appears in the browser only, where
 * the clock stands at the story's moment.
 */
export function ReplayProvider({
  replay,
  device,
  scene,
  userId,
  path,
  mode,
  children,
}: {
  replay: Replay;
  device: GuideDevice;
  scene: Scene;
  /** The persona; empty for someone without an account. */
  userId: string;
  path: string;
  mode: ModePreference;
  children: ReactNode;
}) {
  // Before the screens inside render and ask for anything.
  const [client] = useState(() => {
    if (typeof window !== 'undefined') {
      installReplay(window, publicEnv.parseServerUrl, replay);
      installDevice(device);
    }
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
  const [started, setStarted] = useState(false);
  useLayoutEffect(() => {
    document.documentElement.dataset.motion = 'reduce';
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser's turn, once
    setStarted(true);
  }, []);
  useEffect(() => playScene(client, scene), [client, scene]);

  return (
    <AppearanceProvider initialMode={mode} initialMotion="reduce">
      <MotionProvider>
        <ParseSessionProvider session={{ sessionToken: 'guide', userId }}>
          <QueryClientProvider client={client}>
            <PlaceProvider path={path}>
              {started ? (
                <MapSourcesProvider sources={keptMap()}>{children}</MapSourcesProvider>
              ) : null}
            </PlaceProvider>
          </QueryClientProvider>
        </ParseSessionProvider>
      </MotionProvider>
    </AppearanceProvider>
  );
}

/** The few streets the guide's maps show, kept with the guide. */
const keptMap = () => ({
  tiles: `${window.location.origin}${KEPT_MAP}streets.json`,
  glyphs: `${window.location.origin}${KEPT_MAP}{fontstack}/{range}.pbf`,
});

/** How long nothing may load before the screen counts as loaded: one answer can lead to the next question. */
const QUIET_MS = 120;
/** A picture that takes longer does not hold the screen back. */
const PICTURES_MS = 4_000;

/**
 * Opens the screen as the guide shows it, once its answers are in, and tells
 * the guide's page that it is ready and where its numbered parts are
 * (components/guide/LiveScreen.tsx).
 */
function playScene(client: QueryClient, scene: Scene) {
  let cancelled = false;
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  async function quiet() {
    for (let still = 0; still < QUIET_MS && !cancelled; still += 30) {
      await pause(30);
      if (client.isFetching() > 0) still = -30;
    }
  }
  async function pictures() {
    const inView = [...document.images].filter((img) => {
      const box = img.getBoundingClientRect();
      return !img.complete && box.bottom > 0 && box.top < window.innerHeight;
    });
    const loaded = inView.map((img) => img.decode().catch(() => undefined));
    await Promise.race([Promise.all(loaded), pause(PICTURES_MS)]);
  }

  async function play() {
    await quiet();
    if (cancelled) return;
    if (scene.open.length) {
      await openScene(scene.open);
      await quiet();
    }
    await document.fonts.ready;
    if (scene.scroll) {
      scrollScene(scene.scroll);
      // What comes into view may load and move things: once more when it has.
      await quiet();
    }
    await pictures();
    if (cancelled) return;
    if (scene.scroll) scrollScene(scene.scroll);
    const parts = measureParts(scene.parts);
    const html = document.documentElement;
    html.dataset.guideParts = JSON.stringify(parts);
    html.dataset.guideScreen = 'ready';
    if (window.parent !== window)
      window.parent.postMessage({ guideScreen: 'ready', parts }, window.location.origin);
  }
  // Without its opening the screen is not what the topic describes: the frame shows the words instead.
  play().catch((err: unknown) => {
    document.documentElement.dataset.guideScreen = 'failed';
    console.error(err);
  });
  return () => {
    cancelled = true;
  };
}
