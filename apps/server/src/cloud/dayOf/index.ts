import type { CloudDeps, ParseSdk } from '../types';
import { registerHelp } from './help';
import { registerPlaces } from './places';

/**
 * Day of: help requests with shared locations, and place search for the trip
 * map (docs/06-architecture.md#maps-places--weather). Weather and the
 * calendar feed come later.
 */
export function registerDayOf(Parse: ParseSdk, deps: CloudDeps) {
  registerHelp(Parse, deps);
  registerPlaces(Parse, deps);
}
