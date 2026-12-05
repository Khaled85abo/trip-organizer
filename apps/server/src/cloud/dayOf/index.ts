import type { CloudDeps, ParseSdk } from '../types';
import { registerHelp } from './help';
import { registerLocationShare } from './locationShare';
import { registerPlaces } from './places';
import { registerRoutes } from './routes';

/**
 * Day of: help requests with shared locations, and place search and routes
 * for the trip map (docs/06-architecture.md#maps-places--weather). Weather and the
 * calendar feed come later.
 */
export function registerDayOf(Parse: ParseSdk, deps: CloudDeps) {
  registerHelp(Parse, deps);
  registerLocationShare(Parse, deps);
  registerPlaces(Parse, deps);
  registerRoutes(Parse, deps);
}
