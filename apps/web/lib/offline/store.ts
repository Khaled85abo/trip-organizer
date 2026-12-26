'use client';

import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import { clear, createStore, del, get, set, type UseStore } from 'idb-keyval';
import { forgetKeptFiles } from './files';
import { newestKept, trimForKeeping } from './keep';
import { forgetPins, readPins } from './pins';
import { forgetKeptTiles } from './mapSources';
import { forgetKeptScreens } from './screens';
import { forgetLocal } from '@/lib/storage/local';
import { forgetPush } from '@/lib/pwa/push';

/**
 * Where the phone keeps a trip for use without a connection
 * (docs/plans/offline.md, step 2): one IndexedDB database of the app's own,
 * one entry per account, holding only what `trimForKeeping` lets through.
 * Wiped, with the kept screens (./screens.ts), files (./files.ts) and pins
 * (./pins.ts), at sign-out and on the signed-out pages (`forgetKeptData`).
 */
const DB = 'trip-organizer-offline';
const STORE = 'kept';

let store: UseStore | null = null;
/** Opened on first use: the server renders the same components and has no IndexedDB. */
const kept = () => (store ??= createStore(DB, STORE));

/** A kept copy older than this is dropped whole: sessions end after 30 days at the latest. */
export const KEEP_MAX_AGE_MS = 30 * 24 * 3_600_000;

/** How much the last save took, in characters of JSON (for the plan's sizes and the budget). */
let lastSize = 0;
export const keptSize = () => lastSize;

/**
 * Off once the account's data was forgotten: a save the signed-in screens had
 * already scheduled must not bring it back after sign-out. On again when a
 * signed-in screen makes a new persister.
 */
let writable = true;

/** When the newest answer in the restored copy arrived; null before a restore. */
let restoredFrom: number | null = null;
export const restoredAt = () => restoredFrom;

/** The persister for one account's kept copy, trimmed on the way in and on the way out. */
export function keptPersister(userId: string): Persister {
  writable = true;
  return createAsyncStoragePersister({
    storage: {
      getItem: (key) => get<string>(key, kept()).then((value) => value ?? null),
      setItem: async (key, value) => {
        if (writable) await set(key, value, kept());
      },
      removeItem: (key) => del(key, kept()),
    },
    key: `queries:${userId}`,
    // Saving serializes the whole kept copy: not on every change of a busy screen.
    throttleTime: 2_000,
    serialize: (client) => {
      const json = JSON.stringify({
        ...client,
        clientState: trimForKeeping(client.clientState, new Date(), readPins(userId)),
      });
      lastSize = json.length;
      return json;
    },
    deserialize: (json) => {
      const client = JSON.parse(json) as PersistedClient;
      const clientState = trimForKeeping(client.clientState, new Date(), readPins(userId));
      restoredFrom = newestKept(clientState);
      return { ...client, clientState };
    },
  });
}

/**
 * Whether the phone may keep anything now: not after sign-out wiped the copy,
 * until the next sign-in. A keep pass still running at sign-out checks it, so
 * it cannot bring back a list, files or streets after the wipe.
 */
export function keepingAllowed(): boolean {
  return writable;
}

/** Forgets everything kept on this phone, for every account: data, screens, files, streets and pins. Never fails. */
export async function forgetKeptData(): Promise<void> {
  writable = false;
  lastSize = 0;
  restoredFrom = null;
  await Promise.all([
    typeof indexedDB === 'undefined' ? undefined : clear(kept()).catch(() => undefined),
    forgetKeptScreens().catch(() => undefined),
    forgetKeptFiles().catch(() => undefined),
    forgetKeptTiles().catch(() => undefined),
    // Nothing more reaches this phone once its account is gone (docs/plans/web-push.md, D5).
    forgetPush().catch(() => undefined),
  ]);
  forgetPins();
  forgetLocal();
}
