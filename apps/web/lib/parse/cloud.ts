'use client';

import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { isBusinessError } from '@trip-organizer/shared';
import { PreviewOnly, refuseInPreview } from '@/lib/preview/preview';
import { isConnectionError } from '@/lib/pwa/connection';
import { loadParse } from './client';
import { useParseSession } from './ParseSessionProvider';

/**
 * Cloud functions are how the app writes (docs/06-architecture.md#data-access--realtime).
 * The session token goes with every call; the SDK never stores a current user.
 */
export async function cloud<T>(
  name: string,
  params: Record<string, unknown>,
  sessionToken?: string,
): Promise<T> {
  refuseInPreview(name);
  return callServer<T>(name, params, sessionToken);
}

/** For what was asked for outside a preview and goes out during one: the outbox's waiting writes. */
export async function callServer<T>(
  name: string,
  params: Record<string, unknown>,
  sessionToken?: string,
): Promise<T> {
  const Parse = await loadParse();
  return (await Parse.Cloud.run(name, params, sessionToken ? { sessionToken } : {})) as T;
}

/**
 * The message key for an error: a stable business reason the server gave
 * (`errors.DEADLINE_PASSED`), the session ending, or a generic failure.
 */
export function errorKey(error: unknown): string {
  if (error instanceof PreviewOnly) return 'errors.PREVIEW';
  const { code, message } = (error ?? {}) as { code?: number; message?: string };
  if (code === 142 && isBusinessError(message)) return `errors.${message}`;
  if (code === 209) return 'errors.SESSION_EXPIRED';
  if (code === 155 || isConnectionError(error)) return 'errors.NETWORK';
  if (code === 119) return 'errors.FORBIDDEN';
  if (code === 142) return 'errors.INVALID';
  return 'errors.GENERIC';
}

/** The server's own validation message, for organizer forms (English only). */
export function errorDetail(error: unknown): string | null {
  const { code, message } = (error ?? {}) as { code?: number; message?: string };
  return code === 142 && message && !isBusinessError(message) ? message : null;
}

/** A Cloud function as a TanStack mutation that refreshes the given queries when it succeeds. */
export function useCloud<P extends Record<string, unknown>, T = unknown>(
  name: string,
  invalidate: QueryKey[] = [],
) {
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: P) => cloud<T>(name, params, sessionToken),
    onSuccess: async () => {
      await Promise.all(invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}
