import type { ExchangeRates } from '@trip-organizer/shared';
import { newKept } from '../kept';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * The European Central Bank's reference rates (docs/plans/well-prepared.md,
 * section 3): about thirty currencies against the euro, new on working days
 * around 16:00. One request for everyone, kept for twelve hours and used past
 * that when the bank does not answer. Nothing about a trip is sent.
 */
const FRESH_MS = 12 * 3_600_000;
const USER_AGENT = 'trip-organizer/1 (exchange rates)';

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

export const newRates = (Parse: ParseSdk, deps: CloudDeps) =>
  newKept(Parse, deps, {
    key: 'ecb',
    url: deps.config.RATES_URL,
    freshMs: FRESH_MS,
    headers: { Accept: 'application/xml, text/xml', 'User-Agent': USER_AGENT },
    read: parseRates,
  });
