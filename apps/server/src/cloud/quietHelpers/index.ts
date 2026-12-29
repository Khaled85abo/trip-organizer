import type { CloudDeps, ParseSdk } from '../types';
import { registerDoors } from './doors';
import { registerMood } from './mood';
import { registerQuestions } from './questions';
import { registerSitOut } from './sitOut';

/** The quiet helpers (docs/plans/quiet-helpers.md). */
export function registerQuietHelpers(Parse: ParseSdk, deps: CloudDeps) {
  registerSitOut(Parse, deps);
  registerMood(Parse, deps);
  registerQuestions(Parse, deps);
  registerDoors(Parse, deps);
}
