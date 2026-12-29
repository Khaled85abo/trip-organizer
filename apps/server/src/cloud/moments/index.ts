import type { CloudDeps, ParseSdk } from '../types';
import { registerBigScreens } from './bigScreens';
import { registerCapsule } from './capsule';
import { registerMapPins } from './mapPins';
import { registerMealKeeps } from './mealKeeps';
import { registerPlaceStories } from './placeStories';
import { registerSyncMoments } from './syncMoments';

/** The shared moments (docs/plans/shared-moments.md). */
export function registerSharedMoments(Parse: ParseSdk, deps: CloudDeps) {
  registerPlaceStories(Parse, deps);
  registerMapPins(Parse);
  registerMealKeeps(Parse);
  registerBigScreens(Parse, deps);
  registerSyncMoments(Parse);
  registerCapsule(Parse);
}
