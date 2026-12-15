import { registerActions } from './actions/actions';
import { registerActivities } from './activities/activities';
import { registerChat } from './chat';
import { registerDashboard } from './dashboard/dashboard';
import { registerDayOf } from './dayOf';
import { registerDirectory } from './directory';
import { registerFacilities } from './facilities';
import { registerFeedback } from './feedback';
import { registerFiles } from './files/files';
import { registerInvitations } from './invitations/invitations';
import { registerMedia } from './media';
import { registerNotifications } from './notify';
import { registerPartners } from './partners/partners';
import { registerPods } from './pods/pods';
import { registerPolls } from './polls';
import { registerProfile } from './profile/profile';
import { registerPush } from './push';
import { registerScenes } from './scenes';
import { registerArchive } from './trips/archive';
import { registerCreateTrip } from './trips/createTrip';
import { registerTripGuards } from './trips/guards';
import { registerUpdateTrip } from './trips/updateTrip';
import type { CloudDeps, ParseSdk } from './types';
import { registerDevSignIn } from './users/devSignIn';
import { registerUserGuards } from './users/guards';
import { registerSignInCode } from './users/signInCode';
import { registerSyncProfile } from './users/syncProfile';

/** Registers every trigger and Cloud function. Called once by Parse Server at start. */
export function registerCloud(Parse: ParseSdk, deps: CloudDeps) {
  registerUserGuards(Parse);
  registerSyncProfile(Parse, deps);
  registerSignInCode(Parse, deps);
  registerDevSignIn(Parse, deps);
  registerTripGuards(Parse);
  registerCreateTrip(Parse, deps);
  registerUpdateTrip(Parse);
  registerArchive(Parse);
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
}
