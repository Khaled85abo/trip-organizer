'use client';

import { useCallback, useState } from 'react';

/**
 * Overlays (popovers, sheets, dialogs) portal into the nearest themed element,
 * not into <body>, so they keep the trip's theme. Attach the returned ref to
 * the trigger; pass the container to the overlay's Portal.
 */
export function usePortalContainer(): [(node: HTMLElement | null) => void, HTMLElement | null] {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const ref = useCallback((node: HTMLElement | null) => {
    setContainer(node?.closest<HTMLElement>('[data-theme]') ?? null);
  }, []);
  return [ref, container];
}
