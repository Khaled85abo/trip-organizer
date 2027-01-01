import type { CloudDeps, ParseSdk } from '../types';
import { registerFollow } from './follow';
import { registerHomeMember } from './member';

/** People at home (docs/plans/people-at-home.md). */
export function registerAtHome(Parse: ParseSdk, deps: CloudDeps) {
  registerHomeMember(Parse, deps);
  registerFollow(Parse, deps);
}
