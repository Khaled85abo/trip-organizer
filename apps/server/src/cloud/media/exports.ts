import { objectIdSchema } from '@trip-organizer/shared';
import { z } from 'zod';
import { exportPath } from '../../files/exportLink';
import { mediaSigningSecret } from '../../files/store';
import { requireUser, tripAccess } from '../context';
import { parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * "Download all" (docs/04-features.md#photos-and-videos): a signed path to
 * the server's ZIP export of every photo and video the caller can see,
 * valid for ten minutes. Any member can ask, in an archived trip too.
 */
export function registerMediaExport(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('mediaArchiveLink', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(z.strictObject({ tripId: objectIdSchema }), request.params);
    await tripAccess(Parse, tripId, user);
    return { path: exportPath(mediaSigningSecret(deps.config), 'trip-media', tripId, user.id!) };
  });
}
