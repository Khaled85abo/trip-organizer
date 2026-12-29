import type { ExchangeRates } from '@trip-organizer/shared';
import { master } from '../context';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * The European Central Bank's reference rates (docs/plans/well-prepared.md,
 * section 3): about thirty currencies against the euro, new on working days
 * around 16:00. One request for everyone, kept for twelve hours and used past
 * that when the bank does not answer. Nothing about a trip is sent.
 */
const FRESH_MS = 12 * 3_600_000;
const RETRY_MS = 10 * 60_000;
const USER_AGENT = 'trip-organizer/1 (exchange rates)';
const KEY = 'ecb';

/** Reads the bank's daily XML; null when it is not what it should be. */
export function parseRates(xml: string): ExchangeRates | null {
  const date = /<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1];
  const perEuro: Record<string, number> = { EUR: 1 };
  for (const [, currency, rate] of xml.matchAll(
    /<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"](\d+(?:\.\d+)?)['"]/g,
  )) {
    const value = Number(rate);
    if (value > 0) perEuro[currency!] = value;
  }
  return date && Object.keys(perEuro).length > 1 ? { date, perEuro } : null;
}

export function newRates(Parse: ParseSdk, deps: CloudDeps) {
  let asking: Promise<ExchangeRates | null> | null = null;
  let failedAt = 0;

  async function load(): Promise<ExchangeRates | null> {
    const row = await new Parse.Query('RateCache').equalTo('key', KEY).first(master);
    const kept = (row?.get('data') as ExchangeRates | undefined) ?? null;
    const fetchedAt = (row?.get('fetchedAt') as Date | undefined)?.getTime() ?? 0;
    if (Date.now() - fetchedAt < FRESH_MS || Date.now() - failedAt < RETRY_MS) return kept;
    try {
      const res = await deps.fetch(deps.config.RATES_URL!, {
        headers: { Accept: 'application/xml, text/xml', 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Rates answered ${res.status}`);
      const data = parseRates(await res.text());
      if (!data) throw new Error('Rates could not be read');
      const next = row ?? new Parse.Object('RateCache');
      next.set({ key: KEY, data, fetchedAt: new Date() });
      await next.save(null, master);
      return data;
    } catch (err) {
      failedAt = Date.now();
      deps.logger.warn({ err: (err as Error).message }, 'Exchange rates unavailable');
      return kept;
    }
  }

  return function rates(): Promise<ExchangeRates | null> {
    if (!deps.config.RATES_URL) return Promise.resolve(null);
    asking ??= load().finally(() => {
      asking = null;
    });
    return asking;
  };
}
