'use client';

import {
  defaultShouldDehydrateQuery,
  MutationCache,
  onlineManager,
  QueryCache,
  QueryClient,
} from '@tanstack/react-query';
import { PersistQueryClientProvider, type Persister } from '@tanstack/react-query-persist-client';
import { useEffect, useState, type ReactNode } from 'react';
import { publicEnv } from '@/lib/env';
import { isKeptKey, KEPT_GC_TIME } from '@/lib/offline/keep';
import { setOutboxDefaults, setOutboxSession } from '@/lib/offline/outbox';
import { isOutboxKey } from '@/lib/offline/outboxRules';
import { KEEP_MAX_AGE_MS, keptPersister, restoredAt } from '@/lib/offline/store';
import { hasPreview } from '@/lib/preview/preview';
import { connection, isConnectionError } from '@/lib/pwa/connection';
import { retriesFor } from './retries';
import { useParseSession } from './ParseSessionProvider';

/** A failure for want of a connection makes the monitor check whether it is lost. */
function noteFailure(error: unknown) {
  if (isConnectionError(error)) connection().suspect();
}

const nothingKept: Persister = {
  persistClient: () => undefined,
  restoreClient: () => undefined,
  removeClient: () => undefined,
};

function noteAnswer() {
  connection().reached();
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const { userId, sessionToken } = useParseSession();
  // Queued writes go out with the session of the moment they are sent.
  useEffect(() => setOutboxSession(sessionToken), [sessionToken]);
  const [client] = useState(() => {
    setOutboxSession(sessionToken);
    const queryClient = new QueryClient({
      queryCache: new QueryCache({ onError: noteFailure, onSuccess: noteAnswer }),
      mutationCache: new MutationCache({ onError: noteFailure, onSuccess: noteAnswer }),
      defaultOptions: {
        queries: {
          staleTime: 30_000,
          // Polling is the fallback when LiveQuery cannot connect.
          refetchOnWindowFocus: true,
          retry: (count, error) => {
            if (isConnectionError(error)) noteFailure(error);
            return count < retriesFor(error);
          },
        },
      },
    });
    // The outbox (docs/plans/offline.md, step 6): before the kept copy is restored, so
    // writes queued in an earlier visit know how to go out.
    setOutboxDefaults(queryClient);
    return queryClient;
  });
  // The account's kept copy (docs/plans/offline.md, step 2): what lib/offline/keep.ts allows.
  // Not in a tab with a preview (lib/preview): that starts from what the server says, and leaves
  // the copy, with the writes that wait in it, as it was.
  const [persister] = useState(() => (hasPreview() ? nothingKept : keptPersister(userId)));

  // TanStack Query follows the app's own idea of the connection, not only the
  // browser's: it pauses while the server cannot be reached and refreshes once it can.
  useEffect(() => {
    onlineManager.setEventListener((setOnline) => {
      const monitor = connection();
      setOnline(monitor.get().online);
      return monitor.subscribe(() => setOnline(monitor.get().online));
    });
  }, []);

  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister,
        maxAge: KEEP_MAX_AGE_MS,
        buster: publicEnv.buildStamp,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            defaultShouldDehydrateQuery(query) && isKeptKey(query.queryKey),
          // Only writes waiting in the outbox: everything else is sent or failed already.
          shouldDehydrateMutation: (mutation) =>
            mutation.state.isPaused && isOutboxKey(mutation.options.mutationKey),
        },
        hydrateOptions: { defaultOptions: { queries: { gcTime: KEPT_GC_TIME } } },
      }}
      onSuccess={() => {
        connection().knownAt(restoredAt());
        // Writes queued before the app was closed go out (they wait while offline), then
        // the kept copy, which shows at once but counts as old, refreshes.
        void client.resumePausedMutations().then(() => client.invalidateQueries());
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
