import type { AuroraForecast, KpSlot } from '@trip-organizer/shared';
import { requireUser } from '../context';
import { newKept } from '../kept';
import type { CloudDeps, ParseSdk } from '../types';

/** NOAA works it out anew every three hours. */
const FRESH_MS = 3 * 3_600_000;
const PAST_MS = 6 * 3_600_000;

/** Reads NOAA's list of three-hour periods; null when it is not what it should be. */
export function parseKp(body: string): AuroraForecast | null {
  let rows: unknown;
  try {
    rows = JSON.parse(body);
  } catch {
    return null;
  }
  if (!Array.isArray(rows)) return null;
  const slots = (rows as { time_tag?: unknown; kp?: unknown }[]).flatMap((row): KpSlot[] => {
    // `2026-12-29T18:00:00`, in UTC without saying so.
    const at = Date.parse(`${String(row?.time_tag).replace(' ', 'T').replace(/Z$/, '')}Z`);
    const kp = Number(row?.kp ?? NaN);
    return Number.isFinite(at) && kp >= 0 && kp <= 9
      ? [{ at: new Date(at).toISOString(), kp }]
      : [];
  });
  return slots.length ? { slots } : null;
}

/**
 * How far the northern lights are forecast to reach (docs/plans/close-at-hand.md,
 * section 7): one answer for the whole Earth. The phone works out what it means
 * where the group is, so neither the trip nor its place is asked for.
 */
export function registerAurora(Parse: ParseSdk, deps: CloudDeps) {
  const forecast = newKept(Parse, deps, {
    key: 'kp',
    url: deps.config.AURORA_URL,
    freshMs: FRESH_MS,
    headers: { Accept: 'application/json' },
    read: parseKp,
  });

  Parse.Cloud.define('auroraForecast', async (request): Promise<AuroraForecast> => {
    requireUser(Parse, request.user);
    const since = new Date(Date.now() - PAST_MS).toISOString();
    return { slots: ((await forecast())?.slots ?? []).filter((slot) => slot.at >= since) };
  });
}
