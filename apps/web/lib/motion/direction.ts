'use client';

import { useLocale } from 'next-intl';
import { localeDirection } from '@trip-organizer/shared';

/**
 * Horizontal motion is multiplied by the direction, so swipes and slide-ins
 * flow right to left in RTL (docs/05-design-system.md#internationalization--rtl).
 */
export function useDirection(): 1 | -1 {
  return localeDirection(useLocale()) === 'rtl' ? -1 : 1;
}

export function useDirectionalX(): (x: number) => number {
  const dir = useDirection();
  return (x) => x * dir;
}
