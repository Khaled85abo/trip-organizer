'use client';

import { MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';
import { useOptionalAppearance } from '@/lib/appearance/AppearanceProvider';
import { useTheme } from '@/lib/theme/ThemeContext';

/**
 * Every animated component inherits the theme's spring personality. With
 * reduced motion, Motion drops transform and layout animation and keeps
 * opacity, so movement becomes a cross-fade (docs/05-design-system.md#principles).
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  const { spring } = useTheme();
  const { motion } = useOptionalAppearance();
  return (
    <MotionConfig
      reducedMotion={motion === 'reduce' ? 'always' : 'user'}
      transition={{ type: 'spring', ...spring }}
    >
      {children}
    </MotionConfig>
  );
}
