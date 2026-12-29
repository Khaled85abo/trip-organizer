import type { CloudDeps, ParseSdk } from '../types';
import { registerBook } from './book';
import { registerFootprint } from './footprint';
import { registerGoodToKnow } from './goodToKnow';
import { registerRollCall } from './rollCall';
import { registerTags } from './tags';
import { registerVenues } from './venues';

/** Well prepared, well kept (docs/plans/well-prepared.md). */
export function registerPrepared(Parse: ParseSdk, deps: CloudDeps) {
  registerFootprint(Parse);
  registerGoodToKnow(Parse, deps);
  registerVenues(Parse, deps);
  registerTags(Parse);
  registerRollCall(Parse);
  registerBook(Parse);
}
