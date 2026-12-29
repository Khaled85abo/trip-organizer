'use client';

import { useEffect, type RefObject } from 'react';

/**
 * A full-screen overlay outside a Radix dialog (the safety question, the
 * allergy card shown full screen, the beacon): while it is open everything
 * else on the page is inert, so Tab and a screen reader stay inside it;
 * Escape closes it when it may be closed; focus returns where it was. A Radix
 * sheet open underneath turns taps off for the whole page and closes on a tap
 * outside itself: the overlay takes its own taps, and the sheet stays as it was.
 */
export function useModalIsolation(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onEscape?: () => void,
) {
  useEffect(() => {
    const overlay = ref.current;
    if (!open || !overlay) return;
    const before = document.activeElement as HTMLElement | null;
    // The overlay's own top-level ancestor under <body> stays live; its siblings go inert.
    let top: HTMLElement = overlay;
    while (top.parentElement && top.parentElement !== document.body) top = top.parentElement;
    const made: HTMLElement[] = [];
    overlay.style.pointerEvents = 'auto';
    const keepTap = (e: Event) => e.stopPropagation();
    overlay.addEventListener('pointerdown', keepTap);
    for (const child of Array.from(document.body.children) as HTMLElement[]) {
      if (child === top || child.inert) continue;
      child.inert = true;
      made.push(child);
    }
    // Inside the themed root (portalled there for its colours): its other children go inert too.
    if (top !== overlay)
      for (let node: HTMLElement | null = overlay; node && node !== top; node = node.parentElement)
        for (const sibling of Array.from(node.parentElement?.children ?? []) as HTMLElement[])
          if (sibling !== node && !sibling.inert && !sibling.contains(overlay)) {
            sibling.inert = true;
            made.push(sibling);
          }
    if (!overlay.contains(document.activeElement))
      overlay.querySelector<HTMLElement>('[autofocus], button, a, [tabindex]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onEscape) {
        e.preventDefault();
        onEscape();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      overlay.removeEventListener('pointerdown', keepTap);
      for (const el of made) el.inert = false;
      before?.focus?.();
    };
  }, [ref, open, onEscape]);
}
