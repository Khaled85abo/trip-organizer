'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { ModePreference } from '@trip-organizer/shared';
import { cookieString, MODE_COOKIE, MOTION_COOKIE, type MotionPreference } from './preferences';

interface Appearance {
  mode: ModePreference;
  motion: MotionPreference;
  setMode: (mode: ModePreference) => void;
  setMotion: (motion: MotionPreference) => void;
}

const AppearanceContext = createContext<Appearance | null>(null);

/**
 * Holds the member's colour mode and motion preference. Changing either
 * updates every themed element in place (no reload) and the cookie the
 * server reads on the next request.
 */
export function AppearanceProvider({
  initialMode,
  initialMotion,
  children,
}: {
  initialMode: ModePreference;
  initialMotion: MotionPreference;
  children: ReactNode;
}) {
  const [mode, setModeState] = useState(initialMode);
  const [motion, setMotionState] = useState(initialMotion);

  const setMode = useCallback((next: ModePreference) => {
    setModeState(next);
    document.cookie = cookieString(MODE_COOKIE, next);
    document.querySelectorAll<HTMLElement>('[data-theme]').forEach((el) => {
      el.dataset.mode = next;
    });
  }, []);

  const setMotion = useCallback((next: MotionPreference) => {
    setMotionState(next);
    document.cookie = cookieString(MOTION_COOKIE, next);
    document.documentElement.dataset.motion = next;
  }, []);

  const value = useMemo(
    () => ({ mode, motion, setMode, setMotion }),
    [mode, motion, setMode, setMotion],
  );
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance(): Appearance {
  const ctx = useContext(AppearanceContext);
  if (!ctx) throw new Error('useAppearance needs an AppearanceProvider');
  return ctx;
}

/** Outside a provider (Storybook, tests) appearance falls back to defaults. */
export function useOptionalAppearance(): Pick<Appearance, 'mode' | 'motion'> {
  return useContext(AppearanceContext) ?? { mode: 'auto', motion: 'system' };
}
