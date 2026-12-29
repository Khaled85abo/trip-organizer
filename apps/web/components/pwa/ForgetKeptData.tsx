'use client';

import { useEffect } from 'react';
import { forgetKeptData } from '@/lib/offline/store';

/**
 * On the pages only a signed-out visitor sees (the landing page, sign-in):
 * nothing of any trip stays on the phone once its account is signed out or
 * its session has expired (docs/plans/offline.md, section 4). Sign-out also
 * forgets at once (SettingsYou); this catches whatever a last save left.
 */
export function ForgetKeptData() {
  useEffect(() => {
    void forgetKeptData();
  }, []);
  return null;
}
