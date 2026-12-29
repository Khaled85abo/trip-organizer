'use client';

import { useEffect } from 'react';
import { publicEnv } from '@/lib/env';
import { workerUrl } from '@/lib/offline/mapSources';
import { listenForInstall } from '@/lib/pwa/install';

/**
 * Registers the service worker (public/sw.js: an offline page and cached
 * static files, and the map's streets where the member looked, whose
 * addresses its URL carries) and starts listening for the browser's install prompt.
 * The worker runs in production builds only, so development always serves
 * fresh code.
 */
export function PwaSetup() {
  useEffect(() => {
    // A live screen in the guide's frame is a part of its page, which does this itself.
    if (window.parent !== window) return;
    listenForInstall();
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register(workerUrl({ tiles: publicEnv.mapTilesUrl, glyphs: publicEnv.mapGlyphsUrl }), {
        scope: '/',
        updateViaCache: 'none',
      })
      .catch(() => undefined);
  }, []);
  return null;
}
