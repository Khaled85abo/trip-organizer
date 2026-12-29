'use client';

import { useLocal, writeLocal } from '@/lib/storage/local';

/**
 * The simple view (docs/plans/quiet-helpers.md, section 6), chosen on this
 * phone. It is a way of showing the app, like the colour mode, and says
 * nothing about a trip: it stays after signing out, so somebody who needs it
 * does not have to find it again (not in LOCAL_PREFIXES).
 */
const KEY = 'to_simple';

export function useSimpleView(): [boolean, (on: boolean) => void] {
  return [useLocal(KEY) === '1', (on) => writeLocal(KEY, on ? '1' : null)];
}
