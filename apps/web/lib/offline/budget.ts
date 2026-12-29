'use client';

import { tellWorker, SCREENS_CACHE } from './screens';
import { FILES_CACHE } from './files';
import { TILES_CACHE } from './mapSources';
import { readLocal, writeLocal } from '@/lib/storage/local';

/**
 * The storage budget (docs/plans/offline.md, step 7, D5): at most 50 MB for
 * the whole app, read with `navigator.storage.estimate()`. Above it the map's
 * streets go first, least recently used first, then documents not needed in
 * the next 48 hours (step-less, then pinned). The trip's data, its screens,
 * the cover and the next days' plates are never given up. The app does not
 * ask for persistent storage: the phone may still clear it, and the app then
 * loads again online.
 */
export const BUDGET_BYTES = 50 * 1024 * 1024;
/** Once documents had to go, they stay out for this long, so they are not fetched again at once. */
export const TIGHT_MS = 24 * 3_600_000;

export interface KeptEntry {
  key: string;
  size: number;
  /** When it was last kept or used (ms). */
  at: number;
}

export interface KeptFileEntry extends KeptEntry {
  /** For a document's file; null for the cover and the plates, which stay. */
  documentId: string | null;
}

export interface EvictionPlan {
  tiles: string[];
  files: string[];
  freed: number;
  /** How far over the budget the app was before. */
  over: number;
  /** Documents had to go: keep them out for a while. */
  tight: boolean;
}

/** What to give up to come back under the budget, in the plan's order. Pure. */
export function planEviction(input: {
  used: number;
  budget?: number;
  tiles: KeptEntry[];
  files: KeptFileEntry[];
  /** Documents needed in the next 48 hours: never given up. */
  soon: ReadonlySet<string>;
  pinned: ReadonlySet<string>;
}): EvictionPlan {
  const over = input.used - (input.budget ?? BUDGET_BYTES);
  const plan: EvictionPlan = {
    tiles: [],
    files: [],
    freed: 0,
    over: Math.max(0, over),
    tight: false,
  };
  if (over <= 0) return plan;
  for (const tile of [...input.tiles].sort((a, b) => a.at - b.at)) {
    if (plan.freed >= over) return plan;
    plan.tiles.push(tile.key);
    plan.freed += tile.size;
  }
  const spare = input.files.filter((f) => f.documentId && !input.soon.has(f.documentId));
  const largest = (a: KeptFileEntry, b: KeptFileEntry) => b.size - a.size;
  for (const file of [
    ...spare.filter((f) => !input.pinned.has(f.documentId!)).sort(largest),
    ...spare.filter((f) => input.pinned.has(f.documentId!)).sort(largest),
  ]) {
    if (plan.freed >= over) break;
    plan.files.push(file.key);
    plan.freed += file.size;
    plan.tight = true;
  }
  return plan;
}

const TIGHT_KEY = 'to_budget:tight';
const SWEPT_KEY = 'to_budget:swept';

/** Whether documents were given up lately: they stay out until it passes. */
export function isTight(now = Date.now()): boolean {
  const at = Number(readLocal(TIGHT_KEY));
  return Boolean(at) && now - at < TIGHT_MS;
}

/** When the last daily sweep ran (ms), or 0. */
export function lastSweep(): number {
  return Number(readLocal(SWEPT_KEY)) || 0;
}

export function markSwept(now = Date.now()) {
  writeLocal(SWEPT_KEY, String(now));
}

async function entries(cacheName: string) {
  const cache = await caches.open(cacheName);
  const list: (KeptEntry & { path: string })[] = [];
  for (const request of await cache.keys()) {
    const copy = await cache.match(request);
    const at = copy?.headers.get('x-kept-at') ?? '';
    list.push({
      key: request.url,
      path: new URL(request.url).pathname,
      size: Number(copy?.headers.get('x-kept-size')) || 0,
      at: Number(at) || Date.parse(at) || 0,
    });
  }
  return { cache, list };
}

/** How much the app takes on this phone: the browser's estimate, else what the app knows. */
export async function storageUsed(known = 0): Promise<{ used: number; estimated: boolean }> {
  const estimate = await navigator.storage?.estimate?.().catch(() => undefined);
  return typeof estimate?.usage === 'number'
    ? { used: estimate.usage, estimated: true }
    : { used: known, estimated: false };
}

/**
 * Comes back under the budget: measures, plans and gives up what the plan
 * says. Run after each keep pass (components/pwa/KeepAhead.tsx).
 */
export async function enforceBudget(
  soon: ReadonlySet<string>,
  pinned: ReadonlySet<string>,
  budget = BUDGET_BYTES,
): Promise<EvictionPlan | null> {
  if (typeof caches === 'undefined') return null;
  const tiles = await entries(TILES_CACHE);
  const files = await entries(FILES_CACHE);
  const known = [...tiles.list, ...files.list].reduce((sum, e) => sum + e.size, 0);
  const { used } = await storageUsed(known);
  const plan = planEviction({
    used,
    budget,
    tiles: tiles.list,
    files: files.list.map((f) => ({
      ...f,
      documentId: /^\/__kept-file\/Document\/([A-Za-z0-9]{1,32})\//.exec(f.path)?.[1] ?? null,
    })),
    soon,
    pinned,
  });
  for (const key of plan.tiles) await tiles.cache.delete(key);
  for (const key of plan.files) await files.cache.delete(key);
  if (plan.tight) writeLocal(TIGHT_KEY, String(Date.now()));
  return plan;
}

/** Asks the keep pass to run again (after *Clear*). */
export const KEEP_AGAIN_EVENT = 'to-keep-again';

/**
 * *Clear* in Settings: gives up the kept screens, files and streets, keeping
 * the trip's data and anything waiting in the outbox; what the trips need now
 * comes back while online.
 */
export async function clearKeptCopies(): Promise<void> {
  await tellWorker({ type: 'forget' });
  if (typeof caches !== 'undefined')
    await Promise.all(
      [SCREENS_CACHE, FILES_CACHE, TILES_CACHE].map((name) =>
        caches.delete(name).catch(() => false),
      ),
    );
  writeLocal(TIGHT_KEY, null);
  window.dispatchEvent(new Event(KEEP_AGAIN_EVENT));
}
