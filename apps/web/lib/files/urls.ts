'use client';

import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { FileVariant } from '@trip-organizer/shared';
import { keptFileUrls } from '@/lib/offline/files';
import { cloud } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useConnection } from '@/lib/pwa/connection';

/**
 * Signed file URLs (docs/06-architecture.md#files). Files are private: the
 * `fileUrls` Cloud function returns short-lived URLs only for objects the
 * member can read. Requests made in the same tick are batched into one call,
 * so a list of avatars or a photo grid costs one round trip.
 */
export interface FileUrl {
  url: string;
  contentType: string;
  size: number;
  width?: number;
  height?: number;
  dominant?: string;
  name?: string;
  /** The named place the file fills (a scene set's plate). */
  slot?: string;
}

interface Batch {
  ids: Set<string>;
  waiters: Map<string, { resolve: (v: FileUrl[]) => void; reject: (e: unknown) => void }[]>;
}

const batches = new Map<string, Batch>();

function load(
  className: string,
  id: string,
  variant: FileVariant,
  download: boolean,
  sessionToken: string,
): Promise<FileUrl[]> {
  const batchKey = [className, variant, download, sessionToken].join('|');
  let batch = batches.get(batchKey);
  if (!batch) {
    const fresh: Batch = { ids: new Set(), waiters: new Map() };
    batch = fresh;
    batches.set(batchKey, fresh);
    queueMicrotask(() => {
      batches.delete(batchKey);
      void flush(className, variant, download, sessionToken, fresh);
    });
  }
  batch.ids.add(id);
  return new Promise((resolve, reject) => {
    const list = batch.waiters.get(id) ?? [];
    list.push({ resolve, reject });
    batch.waiters.set(id, list);
  });
}

async function flush(
  className: string,
  variant: FileVariant,
  download: boolean,
  sessionToken: string,
  batch: Batch,
) {
  const ids = [...batch.ids];
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    try {
      const { files } = await cloud<{ files: Record<string, FileUrl[]> }>(
        'fileUrls',
        { className, ids: chunk, variant, download },
        sessionToken,
      );
      for (const id of chunk)
        for (const w of batch.waiters.get(id) ?? []) w.resolve(files[id] ?? []);
    } catch (error) {
      for (const id of chunk) for (const w of batch.waiters.get(id) ?? []) w.reject(error);
    }
  }
}

/** Signed links for some objects' files at once (keeping files for offline use). */
export async function fetchFileUrls(
  className: string,
  ids: string[],
  variant: FileVariant,
  sessionToken: string,
): Promise<Record<string, FileUrl[]>> {
  const all: Record<string, FileUrl[]> = {};
  for (let i = 0; i < ids.length; i += 100) {
    const { files } = await cloud<{ files: Record<string, FileUrl[]> }>(
      'fileUrls',
      { className, ids: ids.slice(i, i + 100), variant, download: false },
      sessionToken,
    );
    Object.assign(all, files);
  }
  return all;
}

/** URLs live at least 15 minutes; refresh well before that. */
const STALE_MS = 9 * 60_000;

const fileQuery = (
  className: string,
  id: string,
  variant: FileVariant,
  download: boolean,
  sessionToken: string,
) => ({
  queryKey: ['file', className, id, variant, download] as const,
  queryFn: () => load(className, id, variant, download, sessionToken),
  staleTime: STALE_MS,
  gcTime: 2 * STALE_MS,
  refetchInterval: STALE_MS,
});

/**
 * The files of one object (most classes have one; messages may have several).
 * Without a link (offline, or the call failed), the phone's kept copy when
 * there is one (lib/offline/files.ts): the trip's cover, its plates, its
 * kept documents.
 */
export function useFileUrls(
  className: string,
  id: string | null | undefined,
  variant: FileVariant = 'thumb',
  download = false,
): UseQueryResult<FileUrl[]> {
  const { sessionToken } = useParseSession();
  const { online } = useConnection();
  const signed = useQuery({
    ...fileQuery(className, id ?? '', variant, download, sessionToken),
    enabled: Boolean(id),
  });
  const kept = useQuery({
    queryKey: ['keptFile', className, id, variant] as const,
    queryFn: () => keptFileUrls(className, id!, variant),
    enabled: Boolean(id) && !download && !signed.data && (!online || signed.isError),
    // Read from the phone, never the network: it must not wait for a connection.
    networkMode: 'always',
    staleTime: Infinity,
  });
  if (signed.data || !kept.data) return signed;
  // Shown as an answer: the kept copy stands in for the link until it can be had.
  return {
    ...signed,
    data: kept.data,
    status: 'success',
    isPending: false,
    isLoading: false,
    isSuccess: true,
    isError: false,
    isLoadingError: false,
    error: null,
  } as unknown as UseQueryResult<FileUrl[]>;
}

/** The first file of each object in a list, keyed by object id. */
export function useFileUrlMap(className: string, ids: string[], variant: FileVariant = 'thumb') {
  const { sessionToken } = useParseSession();
  const results = useQueries({
    queries: ids.map((id) => fileQuery(className, id, variant, false, sessionToken)),
  });
  const map = new Map<string, FileUrl>();
  results.forEach((r, i) => {
    const first = r.data?.[0];
    if (first) map.set(ids[i]!, first);
  });
  return map;
}
