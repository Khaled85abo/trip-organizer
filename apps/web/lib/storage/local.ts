'use client';

import { useSyncExternalStore } from 'react';
import { forgetPreview, isPreviewing } from '@/lib/preview/preview';

/**
 * Small values kept on this phone only (a folded card, a saved picture's
 * fingerprint, packing ticks), read by React without an effect: writes here
 * tell every reader at once, and other tabs through the storage event.
 * Where storage is unavailable (private mode), reads are null and writes are
 * dropped: the feature then lasts for the visit only.
 */
const EVENT = 'to-local-storage';

/**
 * In a preview (lib/preview) the phone remembers nothing of the organizer's
 * own and keeps nothing: a packing tick or a folded card lasts for the page.
 */
const forPreview = new Map<string, string>();

export function readLocal(key: string): string | null {
  if (isPreviewing()) return forPreview.get(key) ?? null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocal(key: string, value: string | null) {
  try {
    if (isPreviewing()) {
      if (value === null) forPreview.delete(key);
      else forPreview.set(key, value);
    } else if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Full or unavailable: nothing to keep.
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: key }));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** A stored string, live. Null on the server and when nothing is stored. */
export function useLocal(key: string | null): string | null {
  return useSyncExternalStore(
    subscribe,
    () => (key ? readLocal(key) : null),
    () => null,
  );
}

/**
 * What the day's companions keep on the phone, by key prefix. Packing ticks
 * can tell a health need (an adrenaline pen), so all of it is wiped at
 * sign-out with the rest of the kept data (lib/offline/store.ts). So is whose
 * phone notifications these are, and *Not now* on their card (`to_push`).
 */
export const LOCAL_PREFIXES = [
  'to_daycard:',
  'to_lockshot:',
  'to_packing:',
  'to_budget:',
  'to_names:',
  'to_medicine:',
  'to_prayer:',
  'to_doors:',
  'to_capsule:',
  'to_money:',
  'to_line:',
  'to_book:',
  'to_push',
  'to_nearby',
  'to_wishes:',
] as const;

export function forgetLocal(): void {
  forgetPreview();
  try {
    for (const key of Object.keys(localStorage))
      if (LOCAL_PREFIXES.some((p) => key.startsWith(p))) localStorage.removeItem(key);
  } catch {
    return;
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: null }));
}
