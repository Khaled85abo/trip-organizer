'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { keptScreenPaths } from '@/lib/offline/screens';
import { useConnection } from '@/lib/pwa/connection';

/**
 * Moving between screens without a connection (docs/plans/offline.md, step 3).
 *
 * Next.js moves between screens by asking the server for them, which fails
 * offline: with `experimental.useOffline` the tap then waits for the
 * connection. For a screen the service worker keeps, waiting is not needed:
 * a tap on its link loads the page itself, which the worker answers from its
 * copy, and the data comes from the phone's kept copy. Links to anything else
 * still wait.
 *
 * Once the connection is back, the server-rendered parts are refreshed: a
 * kept copy's header or tabs may be older than the data.
 */
export function OfflineNavigation() {
  const { online } = useConnection();
  const router = useRouter();
  const kept = useRef<Set<string>>(new Set());
  const wasOffline = useRef(!online);

  useEffect(() => {
    if (online) {
      if (wasOffline.current) router.refresh();
      wasOffline.current = false;
      return;
    }
    wasOffline.current = true;
    void keptScreenPaths().then((paths) => {
      kept.current = paths;
    });
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement;
      if (
        !anchor ||
        (anchor.target && anchor.target !== '_self') ||
        anchor.hasAttribute('download')
      )
        return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      const path = url.pathname.replace(/\/+$/, '');
      if (!kept.current.has(path) || path === window.location.pathname.replace(/\/+$/, '')) return;
      // Before Next.js's own handler (it skips a click already handled): a page load.
      event.preventDefault();
      window.location.assign(url.href);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [online, router]);

  return null;
}
