'use client';

import { useEffect } from 'react';
import { listenForInstall } from '@/lib/pwa/install';

/**
 * Registers the service worker (public/sw.js: an offline page and cached
 * static files) and starts listening for the browser's install prompt.
 * The worker runs in production builds only, so development always serves
 * fresh code.
 */
export function PwaSetup() {
  useEffect(() => {
    listenForInstall();
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .catch(() => undefined);
  }, []);
  return null;
}
