import { setTripCoverInputSchema, type StoredFile } from '@trip-organizer/shared';
import { claimUpload, deleteStoredFiles } from '../files/files';
import { assertWritable, organizerAccess, requireUser, master } from '../context';
import { parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * The trip's cover photo (docs/05-design-system.md#per-trip-personalization).
 * Its dominant colour, measured when it was uploaded, can become the trip's
 * accent; the web corrects its contrast per theme and mode before using it.
 */
export function registerCover(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('setTripCover', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(setTripCoverInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);
    assertWritable(trip);
    const previous = trip.get('coverImage') as StoredFile | undefined;
    let cover = previous;
    if (input.uploadId) {
      cover = await claimUpload(Parse, {
        uploadId: input.uploadId,
        user,
        tripId: input.tripId,
        purposes: ['cover'],
        claimedBy: { className: 'Trip', objectId: input.tripId },
      });
      trip.set('coverImage', cover);
    } else if (input.uploadId === null) {
      cover = undefined;
      trip.unset('coverImage');
    }
    const theme = { ...(trip.get('theme') as Record<string, unknown>) };
    if (input.useAccent && cover?.dominant) theme.accent = cover.dominant.toUpperCase();
    else delete theme.accent;
    trip.set('theme', theme);
    await trip.save(null, master);
    if (previous && previous.key !== cover?.key) await deleteStoredFiles(deps, [previous]);
    return { accent: (theme.accent as string | undefined) ?? null };
  });
}
