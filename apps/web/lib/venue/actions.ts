'use server';

import { isBusinessError, type VenueAnswer, type VenueView } from '@trip-organizer/shared';
import { parseFunction } from '@/lib/parse/server';

/**
 * Server actions for a venue's page (docs/plans/well-prepared.md, section 4).
 * The venue has no account: Parse checks the link's token on every call.
 */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type VenueOutcome = { ok: true; view: VenueView } | { ok: false; reason: string };

function outcome(res: Awaited<ReturnType<typeof parseFunction<VenueView>>>): VenueOutcome {
  if (res.ok && res.result) return { ok: true, view: res.result };
  if (isBusinessError(res.error)) return { ok: false, reason: res.error };
  return { ok: false, reason: 'GENERIC' };
}

export async function loadVenueView(token: string): Promise<VenueOutcome> {
  if (!TOKEN.test(token)) return { ok: false, reason: 'LINK_INVALID' };
  return outcome(await parseFunction<VenueView>('venueView', { token }));
}

export async function answerVenue(token: string, answer: VenueAnswer): Promise<VenueOutcome> {
  if (!TOKEN.test(token)) return { ok: false, reason: 'LINK_INVALID' };
  return outcome(await parseFunction<VenueView>('answerVenue', { token, answer }));
}
