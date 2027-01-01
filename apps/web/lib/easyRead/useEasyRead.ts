'use client';

import { useSimpleView } from '@/lib/simple/useSimpleView';
import { useLocal, writeLocal } from '@/lib/storage/local';

/**
 * *Easy to read* (docs/plans/in-good-company.md, section 3), chosen on this
 * phone and told to nobody. Like the simple view it is a way of showing the
 * app and stays after signing out (not in LOCAL_PREFIXES). The simple view
 * turns it on by itself.
 */
const KEY = 'to_easy';

export function useEasyRead() {
  const own = useLocal(KEY) === '1';
  const [simple] = useSimpleView();
  return {
    on: own || simple,
    /** On because of the simple view: the switch has nothing to turn off. */
    bySimple: simple,
    set: (on: boolean) => writeLocal(KEY, on ? '1' : null),
  };
}
