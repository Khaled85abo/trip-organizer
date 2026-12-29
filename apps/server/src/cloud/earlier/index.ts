import type { ParseSdk } from '../types';
import { registerStepNotes } from './notes';
import { registerEarlierPartners } from './partners';

/** What organizers carry over from earlier trips (docs/plans/close-at-hand.md, section 6). */
export function registerEarlier(Parse: ParseSdk) {
  registerEarlierPartners(Parse);
  registerStepNotes(Parse);
}
