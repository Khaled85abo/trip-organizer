import {
  startSyncMomentInputSchema,
  SYNC_LEAD_MS,
  SYNC_REST_MS,
  SYNC_SECONDS,
  syncMomentTripInputSchema,
  type SyncMoment,
  type SyncMomentAnswer,
  type SyncMomentKind,
} from '@trip-organizer/shared';
import {
  assertWritable,
  keyedLock,
  master,
  organizerAccess,
  requireUser,
  tripAccess,
  tripAcl,
  type ParseObject,
} from '../context';
import { invalid, parseInput } from '../errors';
import type { ParseSdk } from '../types';

const HOUR = 3_600_000;

/**
 * Phones in sync (docs/plans/shared-moments.md, section 6): every phone with
 * the trip open lights up, waves, counts down or raises a toast together. The
 * moment starts a few seconds after the organizer's tap, at a time on the
 * server's clock, and each phone works out how far off its own clock is. One
 * at a time, for organizers only (D8), and never a notification: people are
 * in the same room.
 */
export function registerSyncMoments(Parse: ParseSdk) {
  const lock = keyedLock();

  const rowOf = (trip: ParseObject) =>
    new Parse.Query('SyncMoment').equalTo('trip', trip).first(master);

  const answer = (row: ParseObject | undefined): SyncMomentAnswer => {
    const now = new Date();
    if (!row || (row.get('endsAt') as Date) <= now) return { now: now.toISOString(), moment: null };
    const startAt = (row.get('startAt') as Date).toISOString();
    const moment: SyncMoment = {
      id: `${row.id}:${startAt}`,
      kind: row.get('kind') as SyncMomentKind,
      text: row.get('text') ?? null,
      startAt,
      endsAt: (row.get('endsAt') as Date).toISOString(),
    };
    return { now: now.toISOString(), moment };
  };

  Parse.Cloud.define('startSyncMoment', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(startSyncMomentInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);
    assertWritable(trip);
    const release = await lock(input.tripId);
    try {
      const now = Date.now();
      const existing = await rowOf(trip);
      if (existing) {
        const rested = (existing.get('startAt') as Date).getTime() - SYNC_LEAD_MS + SYNC_REST_MS;
        if ((existing.get('endsAt') as Date).getTime() > now || rested > now)
          throw invalid('MOMENT_RUNNING');
      }
      const row = existing ?? new Parse.Object('SyncMoment');
      const startAt = new Date(now + SYNC_LEAD_MS);
      const endsAt = new Date(startAt.getTime() + SYNC_SECONDS[input.kind] * 1_000);
      row.set({ trip, kind: input.kind, startAt, endsAt, purgeAt: new Date(now + HOUR) });
      if (input.text) row.set('text', input.text);
      else row.unset('text');
      row.setACL(tripAcl(Parse, input.tripId));
      await row.save(null, master);
      return answer(row);
    } finally {
      release();
    }
  });

  /** Ends it on every phone. */
  Parse.Cloud.define('stopSyncMoment', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(syncMomentTripInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const release = await lock(tripId);
    try {
      const row = await rowOf(trip);
      const now = new Date();
      if (row && (row.get('endsAt') as Date) > now) {
        row.set('endsAt', now);
        await row.save(null, master);
      }
      return { stopped: true };
    } finally {
      release();
    }
  });

  Parse.Cloud.define('syncMoment', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(syncMomentTripInputSchema, request.params);
    const { trip } = await tripAccess(Parse, tripId, user);
    return answer(await rowOf(trip));
  });
}
