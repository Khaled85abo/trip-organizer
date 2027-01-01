'use client';

import {
  onlineManager,
  useMutationState,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';
import { callServer } from '@/lib/parse/cloud';
import { refuseInPreview } from '@/lib/preview/preview';
import { timelineKey } from '@/lib/parse/timeline';
import { isConnectionError } from '@/lib/pwa/connection';
import {
  isOutboxFunction,
  OUTBOX_KEY,
  outboxTarget,
  type OutboxEntry,
  type OutboxFunction,
  type OutboxWrite,
} from './outboxRules';

/**
 * The outbox (docs/plans/offline.md, step 6): writes that wait for the
 * connection instead of failing. Each is a TanStack mutation under
 * `OUTBOX_KEY`, run one at a time in the order made (one scope). Offline it
 * pauses; TanStack follows the app's connection monitor (QueryProvider), so it
 * goes out once the server answers. Paused writes are kept with the account's
 * copy on the phone (lib/offline/store.ts) and resumed after a restart.
 */
const DAY = 86_400_000;

/** The session queued writes go out with: the one of the moment they are sent. */
let sessionToken = '';
export function setOutboxSession(token: string) {
  sessionToken = token;
}

/** How queued writes run, set once on the client, before the kept copy is restored. */
export function setOutboxDefaults(client: QueryClient) {
  client.setMutationDefaults(OUTBOX_KEY, {
    mutationFn: (write: OutboxWrite) => {
      // Only the outbox's own writes, whatever a restored copy says.
      if (!isOutboxFunction(write.fn)) throw new Error('Not an outbox write');
      return callServer(write.fn, write.params, sessionToken);
    },
    scope: { id: 'outbox' },
    // A lost connection keeps trying (TanStack waits while offline); a refusal does not.
    retry: (_count, error) => isConnectionError(error),
    retryDelay: (attempt) => Math.min(30_000, 1_000 * 2 ** attempt),
    // A refusal stays on its row for a day, then goes.
    gcTime: DAY,
    onSuccess: (_data, write: OutboxWrite) => {
      void client.invalidateQueries({ queryKey: timelineKey(write.tripId) });
      // The member's journeys for the people at home (lib/parse/atHome.ts).
      if (write.fn === 'reportHomeLeg')
        void client.invalidateQueries({ queryKey: ['trip', write.tripId, 'home'] });
    },
  });
}

/**
 * Sends a write now, or keeps it to send later: `sent` once the server took
 * it, `queued` as soon as it waits for the connection. A refusal throws, as
 * a direct call would.
 */
export function useSendOrQueue() {
  const client = useQueryClient();
  return useCallback(
    async (fn: OutboxFunction, params: Record<string, unknown>, tripId: string) => {
      // Before it waits: a write queued in a preview would go out once the preview is over.
      refuseInPreview(fn);
      const cache = client.getMutationCache();
      const mutation = cache.build(client, { mutationKey: [...OUTBOX_KEY, fn] });
      const write: OutboxWrite = {
        fn,
        params,
        tripId,
        target: outboxTarget(fn, params),
        at: new Date().toISOString(),
      };
      return new Promise<'sent' | 'queued'>((resolve, reject) => {
        let settled = false;
        const finish = (outcome: 'sent' | 'queued' | Error) => {
          if (settled) return;
          settled = true;
          unsubscribe();
          if (outcome instanceof Error) reject(outcome);
          else resolve(outcome);
        };
        const unsubscribe = cache.subscribe((event) => {
          if (event.mutation === mutation && mutation.state.isPaused) finish('queued');
        });
        mutation.execute(write).then(
          () => finish('sent'),
          (error: Error) => finish(error),
        );
        if (!onlineManager.isOnline()) finish('queued');
      });
    },
    [client],
  );
}

/** The trip's queued and refused writes, live. */
export function useOutbox(tripId: string): OutboxEntry[] {
  return useMutationState({
    filters: {
      mutationKey: OUTBOX_KEY,
      predicate: (m) => (m.state.variables as OutboxWrite | undefined)?.tripId === tripId,
    },
    select: (m): OutboxEntry => ({
      id: m.mutationId,
      write: m.state.variables as OutboxWrite,
      status: m.state.status,
      paused: m.state.isPaused,
      error: m.state.error,
    }),
  });
}

/** How many writes wait, across trips: for the connection notice. */
export function useOutboxCount(): number {
  return useMutationState({
    filters: { mutationKey: OUTBOX_KEY, status: 'pending' },
    select: (m) => m.mutationId,
  }).length;
}

/** Puts a refusal away once the member has seen it. */
export function useDismissOutbox() {
  const client = useQueryClient();
  return useCallback(
    (id: number) => {
      const cache = client.getMutationCache();
      const mutation = cache.getAll().find((m) => m.mutationId === id);
      if (mutation) cache.remove(mutation);
    },
    [client],
  );
}
