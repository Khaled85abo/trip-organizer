'use client';

import { useSyncExternalStore } from 'react';

/**
 * The documents a member keeps on this phone for a trip's whole window, not
 * only from 48 hours before their step (docs/plans/offline.md, D3): "Keep
 * offline" in the documents vault. On this phone only, per account; wiped at
 * sign-out with everything else kept (lib/offline/store.ts).
 */
const PREFIX = 'trip-organizer:pins:';
const EMPTY: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const snapshots = new Map<string, ReadonlySet<string>>();

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Storage refused (a private window in some browsers): no pins, nothing breaks.
    return null;
  }
}

/** The pinned document ids of an account. */
export function readPins(userId: string): ReadonlySet<string> {
  const cached = snapshots.get(userId);
  if (cached) return cached;
  let pins: ReadonlySet<string> = EMPTY;
  try {
    const raw = storage()?.getItem(PREFIX + userId);
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(ids))
      pins = new Set(ids.filter((id): id is string => typeof id === 'string'));
  } catch {
    pins = EMPTY;
  }
  snapshots.set(userId, pins);
  return pins;
}

/** Pins a document, or unpins it. */
export function setPinned(userId: string, documentId: string, pinned: boolean): void {
  const next = new Set(readPins(userId));
  if (pinned) next.add(documentId);
  else next.delete(documentId);
  try {
    storage()?.setItem(PREFIX + userId, JSON.stringify([...next]));
  } catch {
    // Full or refused: the pin lasts only as long as the page.
  }
  snapshots.set(userId, next);
  for (const listener of listeners) listener();
}

/** Forgets every account's pins (sign-out). */
export function forgetPins(): void {
  const store = storage();
  if (store) {
    for (const key of Object.keys(store)) if (key.startsWith(PREFIX)) store.removeItem(key);
  }
  snapshots.clear();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The account's pins, for a component. */
export function usePins(userId: string): ReadonlySet<string> {
  return useSyncExternalStore(
    subscribe,
    () => readPins(userId),
    () => EMPTY,
  );
}
