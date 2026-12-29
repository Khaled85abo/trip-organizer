'use client';

import { useEffect, useState } from 'react';
import type { BigScreenScene, BigScreenView } from '@trip-organizer/shared';
import { cloud } from '@/lib/parse/cloud';

const POLL_MS = 5_000;
const SLOWEST_MS = 60_000;
const SCENE_MS = 15 * 60_000;

const isEnded = (error: unknown) => (error as { message?: string })?.message === 'LINK_INVALID';

/**
 * What the screen shows, asked for every few seconds, so a switch on the
 * organizer's phone shows at once. Without a connection the last answer stays
 * up and the screen asks less and less often; an ended link stops it. Asked
 * directly from the browser, not through a server action: those stop working
 * in a page left open over a new release.
 */
export function useBigScreen(token: string, initial: BigScreenView | null, ended = false) {
  const [view, setView] = useState(initial);
  const [gone, setGone] = useState(ended);
  const [offline, setOffline] = useState(false);
  /** How far this device's clock is behind the server's; null until an answer told. */
  const [skewMs, setSkewMs] = useState<number | null>(null);
  useEffect(() => {
    if (gone) return;
    let stop = false;
    let timer = 0;
    let wait = POLL_MS;
    const ask = async () => {
      try {
        const asked = Date.now();
        const next = await cloud<BigScreenView>('bigScreenView', { token });
        if (stop) return;
        const took = Date.now() - asked;
        const skew = Date.parse(next.now) + took / 2 - Date.now();
        // Small differences are the network's, not the clock's.
        setSkewMs((was) => (was === null || Math.abs(was - skew) > 2_000 ? skew : was));
        setView(next);
        setOffline(false);
        wait = POLL_MS;
      } catch (error) {
        if (stop) return;
        if (isEnded(error)) {
          setGone(true);
          return;
        }
        wait = Math.min(wait * 2, SLOWEST_MS);
        setOffline(wait >= SLOWEST_MS / 2);
      }
      timer = window.setTimeout(() => void ask(), wait);
    };
    void ask();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [token, gone]);
  return { view, gone, offline, skewMs };
}

/** The sky behind the day, every quarter of an hour. */
export function useBigScreenScene(token: string, on: boolean) {
  const [scene, setScene] = useState<BigScreenScene | null>(null);
  useEffect(() => {
    if (!on) return;
    let stop = false;
    const ask = () =>
      cloud<BigScreenScene>('bigScreenScene', { token })
        .then((next) => !stop && setScene(next))
        .catch(() => undefined);
    void ask();
    const timer = window.setInterval(() => void ask(), SCENE_MS);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [token, on]);
  return scene;
}
