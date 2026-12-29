import type { CloudDeps, ParseSdk } from '../types';
import { registerMealCheck } from './mealCheck';
import { registerPacking } from './packing';
import { registerPassport } from './passport';
import { registerPlanChecks } from './planChecks';
import { registerPostcards } from './postcards';
import { registerSafety } from './safety';

/** The day's companions (docs/plans/day-companions.md). */
export function registerCompanions(Parse: ParseSdk, deps: CloudDeps) {
  registerMealCheck(Parse, deps);
  registerPacking(Parse, deps);
  registerSafety(Parse, deps);
  registerPlanChecks(Parse, deps);
  registerPassport(Parse, deps);
  registerPostcards(Parse, deps);
}
