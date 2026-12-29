'use client';

import { useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect } from 'react';
import { publicEnv } from '@/lib/env';
import { connection } from '@/lib/pwa/connection';
import { loadParse, type Parse } from './client';

type LiveQueryClient = InstanceType<Parse['LiveQueryClient']>;
type ParseQuery = InstanceType<Parse['Query']>;

let client: Promise<LiveQueryClient> | null = null;

/**
 * One LiveQuery connection for the whole app. The SDK's default client is
 * created after an await, so concurrent subscribers (React Strict Mode mounts
 * effects twice) each opened their own socket, and an unsubscribe could land
 * on the wrong one and cancel a live subscription.
 */
export function getLiveQueryClient(): Promise<LiveQueryClient> {
  client ??= loadParse().then((Parse) => {
    const live = new Parse.LiveQueryClient({
      applicationId: publicEnv.parseAppId,
      serverURL: publicEnv.parseLiveQueryUrl,
    });
    // The socket is the first to notice a lost connection when nothing is loading.
    live.on('open', () => connection().reached());
    live.on('close', () => connection().suspect());
    live.open();
    return live;
  });
  return client;
}

/** One subscription for every component that follows the same query. */
interface Shared {
  users: number;
  stop: () => void;
  /** Closes it once nobody has needed it for a moment. */
  closing?: ReturnType<typeof setTimeout>;
}
const subscriptions = new WeakMap<QueryClient, Map<string, Shared>>();

/** Going to the next screen, or Strict Mode's second mount, takes over what the last one held. */
const LINGER_MS = 1_000;

function follow(
  makeQuery: (Parse: Parse) => ParseQuery,
  sessionToken: string,
  queryClient: QueryClient,
  queryKey: QueryKey,
): () => void {
  let cancelled = false;
  let unsubscribe: (() => void) | undefined;
  void (async () => {
    try {
      const [Parse, live] = await Promise.all([loadParse(), getLiveQueryClient()]);
      if (cancelled) return;
      const subscription = live.subscribe(makeQuery(Parse), sessionToken);
      if (!subscription) return;
      const refresh = () => void queryClient.invalidateQueries({ queryKey });
      for (const event of ['create', 'update', 'delete', 'enter', 'leave'] as const) {
        subscription.on(event, refresh);
      }
      // A reconnect may have missed events: refetch.
      subscription.on('open', refresh);
      unsubscribe = () => void live.unsubscribe(subscription);
    } catch {
      // No live updates; focus refetch remains.
    }
  })();
  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}

/**
 * Refreshes a TanStack query whenever objects matching `makeQuery` are created,
 * updated or deleted (docs/06-architecture.md#data-access--realtime). If the
 * WebSocket is unavailable, refetch on focus still keeps data current.
 *
 * Components that follow the same query (the same `queryKey` and `deps`) share
 * one subscription. A dozen of them read the timeline on a busy screen, nine
 * subscriptions each: together they passed the 100 the server allows one
 * connection, and the last ones silently got no live updates.
 */
export function useLiveInvalidation(
  makeQuery: (Parse: Parse) => ParseQuery,
  sessionToken: string,
  queryKey: QueryKey,
  deps: readonly unknown[],
) {
  const queryClient = useQueryClient();
  useEffect(() => {
    let mine = subscriptions.get(queryClient);
    if (!mine) subscriptions.set(queryClient, (mine = new Map()));
    const all = mine;
    const id = JSON.stringify([sessionToken, queryKey, deps]);
    let shared = all.get(id);
    if (!shared) {
      shared = { users: 0, stop: follow(makeQuery, sessionToken, queryClient, queryKey) };
      all.set(id, shared);
    }
    clearTimeout(shared.closing);
    shared.users++;
    const held = shared;
    return () => {
      if (--held.users > 0) return;
      held.closing = setTimeout(() => {
        all.delete(id);
        held.stop();
      }, LINGER_MS);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass the query's inputs as deps
  }, [sessionToken, queryClient, ...deps]);
}
