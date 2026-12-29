'use client';

import { useEffect } from 'react';

/**
 * Keeps the screen on while `active` (a ticket's code shown at the gate):
 * the Screen Wake Lock API. A browser cannot raise the screen's brightness;
 * the code is drawn black on white so it scans at any. Where the API is
 * missing or refused, nothing happens. The lock ends when the page is hidden,
 * so it is taken again when the page comes back.
 */
export function useScreenAwake(active: boolean) {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const take = () =>
      navigator.wakeLock
        .request('screen')
        .then((sentinel) => {
          if (done) void sentinel.release();
          else lock = sentinel;
        })
        .catch(() => undefined);
    void take();
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !done) void take();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}
