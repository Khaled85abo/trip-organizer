'use client';

import { useSyncExternalStore } from 'react';
import { publicEnv } from '@/lib/env';

/**
 * Whether the app can reach its server (docs/06-architecture.md#offline--pwa),
 * for the notice that says so and for TanStack Query, which pauses loading and
 * retrying while offline and refreshes what is shown once the connection is back.
 *
 * The browser's own signal comes first: when it says it is offline, it is. It
 * says online whenever the phone has a network, though, even a café's Wi-Fi
 * that leads nowhere or a mobile signal too weak to carry anything; so a
 * request that fails for want of a connection, or the live socket closing,
 * leads to a check: a GET of the server's health route. Any answer at all, even
 * an error status, means the connection works. While offline the check is
 * repeated, less and less often, and at once when the browser reports a
 * network again or the app comes back to the screen.
 */
export interface ConnectionState {
  online: boolean;
  /** A check is under way (the notice's "Try again"). */
  checking: boolean;
  /**
   * When the server last answered before the connection was lost, so the
   * notice can say how old what is shown is. Null while online, and when it
   * never answered in this session.
   */
  updatedAt: number | null;
}

export interface ConnectionMonitor {
  get(): ConnectionState;
  subscribe(listener: () => void): () => void;
  /** A request failed for want of a connection: check whether it is lost. */
  suspect(): void;
  /** The server answered: the connection works. */
  reached(): void;
  /**
   * Data kept from an earlier visit arrived from the server at `at`: the age
   * the notice gives when the app opens without a connection. Says nothing
   * about the connection itself.
   */
  knownAt(at: number | null): void;
  /** Check now; resolves to whether the server answered. */
  check(): Promise<boolean>;
  /** Follows the browser's network and visibility events; returns the cleanup. */
  start(): () => void;
}

export interface ConnectionOptions {
  /** Whether the server answers. */
  probe: () => Promise<boolean>;
  /** The browser's own idea (`navigator.onLine`). */
  browserOnline: () => boolean;
  now?: () => number;
  /** While offline, check again after each of these in turn, then every last one. */
  retryMs?: readonly number[];
  /** While online, failures lead to a check at most this often. */
  suspectEveryMs?: number;
}

export function createConnectionMonitor({
  probe,
  browserOnline,
  now = Date.now,
  retryMs = [5_000, 10_000, 20_000, 30_000],
  suspectEveryMs = 5_000,
}: ConnectionOptions): ConnectionMonitor {
  let state: ConnectionState = { online: browserOnline(), checking: false, updatedAt: null };
  let lastReachedAt: number | null = null;
  let lastSuspectAt = -Infinity;
  let inFlight: Promise<boolean> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryStep = 0;
  const listeners = new Set<() => void>();

  function set(next: Partial<ConnectionState>) {
    const merged = { ...state, ...next };
    if (
      merged.online === state.online &&
      merged.checking === state.checking &&
      merged.updatedAt === state.updatedAt
    )
      return;
    state = merged;
    for (const listener of listeners) listener();
  }

  function clearRetry() {
    if (retryTimer !== null) clearTimeout(retryTimer);
    retryTimer = null;
  }

  function scheduleRetry() {
    clearRetry();
    // Without any network the browser says when one comes back ('online').
    if (!browserOnline()) return;
    const delay = retryMs[Math.min(retryStep, retryMs.length - 1)] ?? 30_000;
    retryStep += 1;
    retryTimer = setTimeout(() => void check(), delay);
  }

  function goOffline() {
    set({ online: false, updatedAt: state.online ? lastReachedAt : state.updatedAt });
    scheduleRetry();
  }

  function goOnline() {
    clearRetry();
    retryStep = 0;
    set({ online: true, updatedAt: null });
  }

  function check(): Promise<boolean> {
    if (inFlight) return inFlight;
    if (!browserOnline()) {
      goOffline();
      return Promise.resolve(false);
    }
    set({ checking: true });
    inFlight = probe()
      .catch(() => false)
      .then((answered) => {
        inFlight = null;
        if (answered) {
          lastReachedAt = now();
          goOnline();
        } else {
          goOffline();
        }
        set({ checking: false });
        return answered;
      });
    return inFlight;
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    suspect() {
      // Offline already: the retries are on their way.
      if (!state.online) return;
      if (now() - lastSuspectAt < suspectEveryMs) return;
      lastSuspectAt = now();
      void check();
    },
    reached() {
      lastReachedAt = now();
      if (!state.online && browserOnline()) goOnline();
    },
    knownAt(at) {
      if (at === null || (lastReachedAt !== null && lastReachedAt >= at)) return;
      lastReachedAt = at;
      if (!state.online && (state.updatedAt === null || state.updatedAt < at))
        set({ updatedAt: at });
    },
    check,
    start() {
      const onOnline = () => {
        retryStep = 0;
        void check();
      };
      const onOffline = () => goOffline();
      const onVisible = () => {
        if (document.visibilityState !== 'visible' || state.online) return;
        retryStep = 0;
        void check();
      };
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
      document.addEventListener('visibilitychange', onVisible);
      return () => {
        clearRetry();
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
        document.removeEventListener('visibilitychange', onVisible);
      };
    },
  };
}

/** Whether a failed request failed for want of a connection (not a refusal or a bug). */
export function isConnectionError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  // Parse's CONNECTION_FAILED.
  if (code === 100) return true;
  // fetch's own failure: Chrome "Failed to fetch", Safari "Load failed", Firefox
  // "NetworkError…". Parse's SDK (8.x, on fetch) passes it on as a ParseError
  // without a code, so it is told by its message, never by its class.
  return (
    code === undefined &&
    typeof message === 'string' &&
    /failed to fetch|load failed|networkerror/i.test(message)
  );
}

/** The server's health route: open to every client and answered without the database. */
async function probeServer(): Promise<boolean> {
  try {
    await fetch(`${publicEnv.parseServerUrl.replace(/\/$/, '')}/health`, {
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(10_000),
    });
    return true;
  } catch {
    return false;
  }
}

let monitor: ConnectionMonitor | null = null;

/** The app's one monitor, started on first use in the browser. */
export function connection(): ConnectionMonitor {
  if (!monitor) {
    monitor = createConnectionMonitor({
      probe: probeServer,
      browserOnline: () => navigator.onLine,
    });
    monitor.start();
  }
  return monitor;
}

const SERVER_STATE: ConnectionState = { online: true, checking: false, updatedAt: null };

/** The connection, for a component: online while rendering on the server. */
export function useConnection(): ConnectionState {
  return useSyncExternalStore(
    (listener) => connection().subscribe(listener),
    () => connection().get(),
    () => SERVER_STATE,
  );
}
