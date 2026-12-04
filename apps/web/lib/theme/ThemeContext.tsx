'use client';

import { createContext, useContext, type ReactNode } from 'react';
import {
  getTheme,
  springPresets,
  type SpringPreset,
  type ThemeDefinition,
  type ThemeId,
} from '@trip-organizer/shared';

interface ThemeContextValue {
  theme: ThemeDefinition;
  spring: SpringPreset;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: getTheme('home'),
  spring: springPresets[getTheme('home').motion],
});

/** Gives components the active theme's definition: its spring personality, ambient effect and celebration. */
export function ThemeProvider({
  themeId,
  children,
}: {
  themeId: ThemeId | string;
  children: ReactNode;
}) {
  const theme = getTheme(themeId);
  return (
    <ThemeContext.Provider value={{ theme, spring: springPresets[theme.motion] }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
