'use client';

import { useEffect, useSyncExternalStore } from 'react';

/**
 * Whether a weather scene is on screen, so the theme's own ambient effect
 * (waves, aurora) steps aside on My Trip (docs/plans/weather-scenes.md, 3.2).
 */
const listeners = new Set<() => void>();
let shownScenes = 0;
const notify = () => listeners.forEach((l) => l());

export function useWeatherSceneShown(): boolean {
  return useSyncExternalStore(
    (on) => {
      listeners.add(on);
      return () => listeners.delete(on);
    },
    () => shownScenes > 0,
    () => false,
  );
}

export function useRegisterWeatherScene(shown: boolean) {
  useEffect(() => {
    if (!shown) return;
    shownScenes++;
    notify();
    return () => {
      shownScenes--;
      notify();
    };
  }, [shown]);
}
