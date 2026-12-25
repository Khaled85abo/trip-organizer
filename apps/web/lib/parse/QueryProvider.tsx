'use client';

import {
  defaultShouldDehydrateQuery,
  MutationCache,
  onlineManager,
  QueryCache,
  QueryClient,
} from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useEffect, useState, type ReactNode } from 'react';
import { publicEnv } from '@/lib/env';
import { isKeptKey, KEPT_GC_TIME } from '@/lib/offline/keep';
import { KEEP_MAX_AGE_MS, keptPersister, restoredAt } from '@/lib/offline/store';
import { connection, isConnectionError } from '@/lib/pwa/connection';
import { isSessionExpired } from './client';
import { useParseSession } from './ParseSessionProvider';

/** A failure for want of a connection makes the monitor check whether it is lost. */
function noteFailure(error: unknown) {
  if (isConnectionError(error)) connection().suspect();
}

function noteAnswer() {
  connection().reached();
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const { userId } = useParseSession();
  const [client] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({ onError: noteFailure, onSuccess: noteAnswer }),
        mutationCache: new MutationCache({ onError: noteFailure, onSuccess: noteAnswer }),
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            // Polling is the fallback when LiveQuery cannot connect.
            refetchOnWindowFocus: true,
            retry: (count, error) => {
              if (isSessionExpired(error)) return false;
              // Lost connections keep trying: TanStack pauses the retries while
              // offline, so what is on screen stays instead of turning into an error.
              if (isConnectionError(error)) {
                noteFailure(error);
                return count < 6;
              }
              return count < 2;
            },
          },
        },
      }),
  );
  // The account's kept copy (docs/plans/offline.md, step 2): what lib/offline/keep.ts allows.
  const [persister] = useState(() => keptPersister(userId));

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
          shouldDehydrateMutation: () => false,
        },
        hydrateOptions: { defaultOptions: { queries: { gcTime: KEPT_GC_TIME } } },
      }}
      onSuccess={() => {
        connection().knownAt(restoredAt());
        // The kept copy shows at once but counts as old: what is on screen refreshes
        // straight away online (a reload shows what changed), and waits offline.
        void client.invalidateQueries();
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
