'use client';

import { useEffect, useRef, useState } from 'react';
import { useOptionalAppearance } from '@/lib/appearance/AppearanceProvider';
import { cx } from '@/lib/cx';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import { useWeatherSceneShown } from '@/lib/weather/sceneShown';
import { useTheme } from '../ThemeContext';

const effects = {
  waves: () => import('./effects/waves'),
  aurora: () => import('./effects/aurora'),
} as const;

/**
 * The theme's animated background. Loaded after first paint and only for the
 * active theme; off under reduced motion; paused while the tab is hidden.
 */
export function AmbientLayer({ position = 'fixed' }: { position?: 'fixed' | 'absolute' }) {
  const { theme } = useTheme();
  const reduced = useReducedMotionPreference();
  // My Trip's weather scene has its own live layer: the theme's effect steps aside.
  const weatherShown = useWeatherSceneShown();
  const off = reduced || weatherShown;
  const { mode } = useOptionalAppearance();
  const ref = useRef<HTMLCanvasElement>(null);
  const [schemeVersion, setSchemeVersion] = useState(0);

  // Colours differ per mode: restart when the device switches light/dark.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSchemeVersion((v) => v + 1);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || off || theme.ambient === 'none') return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    const start = async () => {
      const [{ startAmbient }, { default: effect }] = await Promise.all([
        import('./engine'),
        effects[theme.ambient as keyof typeof effects](),
      ]);
      if (cancelled) return;
      const style = getComputedStyle(canvas);
      const colors = style
        .getPropertyValue('--ambient-colors')
        .trim()
        .split(/\s+/)
        .filter((c) => c.startsWith('#'));
      stop = startAmbient(canvas, effect, { colors, dark: style.colorScheme.includes('dark') });
    };
    // After first paint, so the effect never delays content.
    const handle = window.setTimeout(() => void start(), 0);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
      stop?.();
    };
  }, [theme.ambient, off, mode, schemeVersion]);

  if (theme.ambient === 'none' || off) return null;
  return (
    <canvas
      ref={ref}
      aria-hidden
      data-testid="ambient-layer"
      className={cx(position, 'pointer-events-none inset-0 -z-10 size-full')}
    />
  );
}
