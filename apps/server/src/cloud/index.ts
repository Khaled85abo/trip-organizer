import { registerActions } from './actions/actions';
import { registerOrganizers } from './admin/organizers';
import { registerActivities } from './activities/activities';
import { registerAtHome } from './atHome';
import { registerChat } from './chat';
import { registerCompanions } from './companions';
import { registerDashboard } from './dashboard/dashboard';
import { registerDayOf } from './dayOf';
import { registerDirectory } from './directory';
import { registerCompany } from './company';
import { registerEarlier } from './earlier';
import { registerFacilities } from './facilities';
import { registerFeedback } from './feedback';
import { registerFiles } from './files/files';
import { registerInvitations } from './invitations/invitations';
import { registerLiveQueryGuards } from './liveQuery';
import { registerMedia } from './media';
import { registerNotifications } from './notify';
import { registerPartners } from './partners/partners';
import { registerPlayful } from './playful';
import { registerPods } from './pods/pods';
import { registerPolls } from './polls';
import { registerProfile } from './profile/profile';
import { registerPush } from './push';
import { registerSharedMoments } from './moments';
import { registerPrepared } from './prepared';
import { registerQuietHelpers } from './quietHelpers';
import { registerScenes } from './scenes';
import { registerArchive } from './trips/archive';
import { registerCreateTrip } from './trips/createTrip';
import { registerTripGuards } from './trips/guards';
import { registerMembers } from './trips/members';
import { registerUpdateTrip } from './trips/updateTrip';
import type { CloudDeps, ParseSdk } from './types';
import { registerDevSignIn } from './users/devSignIn';
import { registerUserGuards } from './users/guards';
import { registerSessions } from './users/sessions';
import { registerSignInCode } from './users/signInCode';
import { registerSyncProfile } from './users/syncProfile';

/**
 * Logs failed Cloud function calls without their inputs. Parse's own failure
 * log prints every input (sign-in codes, link tokens, PINs, health data), so
 * it is off (`logLevels` in parseOptions.ts); this one keeps the function,
 * the caller and the error (docs/plans/security-review.md, S2).
 */
const ORIGINAL_DEFINE = Symbol.for('trip-organizer/Parse.Cloud.define');

export function logFailedCalls(Parse: ParseSdk, logger: CloudDeps['logger']) {
  // Parse's SDK is one per process: wrap its own `define`, never a wrapper from an earlier start.
  const cloud = Parse.Cloud as unknown as Record<symbol, typeof Parse.Cloud.define | undefined>;
  const define = (cloud[ORIGINAL_DEFINE] ??= Parse.Cloud.define.bind(Parse.Cloud));
  (Parse.Cloud as { define: unknown }).define = ((
    name: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    handler: (request: any) => unknown,
    ...rest: unknown[]
  ) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (define as any)(
      name,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async (request: any) => {
        try {
          return await handler(request);
        } catch (err) {
          const { code, message } = err as { code?: number; message?: string };
          // Refusals and invalid input are expected; anything else needs a look.
          const expected =
            code === Parse.Error.VALIDATION_ERROR ||
            code === Parse.Error.OPERATION_FORBIDDEN ||
            code === Parse.Error.OBJECT_NOT_FOUND ||
            code === Parse.Error.INVALID_SESSION_TOKEN ||
            code === Parse.Error.CONNECTION_FAILED;
          logger[expected ? 'info' : 'warn'](
            { fn: name, userId: request.user?.id, code, message },
            'Cloud function failed',
          );
          throw err;
        }
      },
      ...rest,
    )) as typeof Parse.Cloud.define;
}

/** Registers every trigger and Cloud function. Called once by Parse Server at start. */
export function registerCloud(Parse: ParseSdk, deps: CloudDeps) {
  logFailedCalls(Parse, deps.logger);
  registerUserGuards(Parse);
  registerSyncProfile(Parse, deps);
  registerSignInCode(Parse, deps);
  registerSessions(Parse);
  registerDevSignIn(Parse, deps);
  registerTripGuards(Parse);
  registerLiveQueryGuards(Parse);
  registerOrganizers(Parse, deps);
  registerCreateTrip(Parse, deps);
  registerUpdateTrip(Parse);
  registerArchive(Parse);
  registerMembers(Parse, deps);
  registerActivities(Parse, deps);
  registerActions(Parse, deps);
  registerProfile(Parse, deps);
  registerInvitations(Parse, deps);
  registerPartners(Parse, deps);
  registerPods(Parse, deps);
  registerDashboard(Parse, deps);
  registerNotifications(Parse);
  // Phase 3
  registerFiles(Parse, deps);
  registerMedia(Parse, deps);
  registerDirectory(Parse, deps);
  registerChat(Parse, deps);
  registerPolls(Parse, deps);
  registerFeedback(Parse, deps);
  registerDayOf(Parse, deps);
  registerFacilities(Parse, deps);
  registerPush(Parse, deps);
  registerScenes(Parse, deps);
  registerCompanions(Parse, deps);
  registerQuietHelpers(Parse, deps);
  registerSharedMoments(Parse, deps);
  registerPrepared(Parse, deps);
  registerEarlier(Parse);
  registerCompany(Parse, deps);
  registerPlayful(Parse);
  registerAtHome(Parse, deps);
}
