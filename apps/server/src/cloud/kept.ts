import { master } from './context';
import type { CloudDeps, ParseSdk } from './types';

const RETRY_MS = 10 * 60_000;

/**
 * An answer of another service that is the same for everyone (exchange rates,
 * the northern lights): asked for once, kept in `RateCache`, and used past its
 * time when the service does not answer. Nothing about a trip is sent.
 */
export function newKept<T>(
  Parse: ParseSdk,
  deps: CloudDeps,
  {
    key,
    url,
    freshMs,
    headers,
    read,
  }: {
    key: string;
    /** Unset: this installation does not ask. */
    url: string | undefined;
    freshMs: number;
    headers?: Record<string, string>;
    /** The answer in our own form; null when it is not what it should be. */
    read: (body: string) => T | null;
  },
): () => Promise<T | null> {
  let asking: Promise<T | null> | null = null;
  let failedAt = 0;

  async function load(): Promise<T | null> {
    const row = await new Parse.Query('RateCache').equalTo('key', key).first(master);
    const kept = (row?.get('data') as T | undefined) ?? null;
    const fetchedAt = (row?.get('fetchedAt') as Date | undefined)?.getTime() ?? 0;
    if (Date.now() - fetchedAt < freshMs || Date.now() - failedAt < RETRY_MS) return kept;
    try {
      const res = await deps.fetch(url!, { headers, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`Answered ${res.status}`);
      const data = read(await res.text());
      if (!data) throw new Error('Could not be read');
      const next = row ?? new Parse.Object('RateCache');
      next.set({ key, data, fetchedAt: new Date() });
      await next.save(null, master);
      return data;
    } catch (err) {
      failedAt = Date.now();
      deps.logger.warn({ key, err: (err as Error).message }, 'Service unavailable');
      return kept;
    }
  }

  return () => {
    if (!url) return Promise.resolve(null);
    asking ??= load().finally(() => {
      asking = null;
    });
    return asking;
  };
}
