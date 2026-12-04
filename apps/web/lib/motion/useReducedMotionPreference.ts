'use client';

import { useSyncExternalStore } from 'react';
import { useOptionalAppearance } from '@/lib/appearance/AppearanceProvider';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

/** The device's reduced-motion setting, updated live when it changes. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    // On the server, assume reduced motion: nothing animates before hydration.
    () => true,
  );
}

/**
 * True when motion should be reduced: the device asks for it, or the member
 * chose "Reduce" in the app (docs/05-design-system.md#principles, rule 6).
 */
export function useReducedMotionPreference(): boolean {
  const system = usePrefersReducedMotion();
  const { motion } = useOptionalAppearance();
  return motion === 'reduce' || system;
}
