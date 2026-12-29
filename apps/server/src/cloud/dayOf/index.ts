import type { CloudDeps, ParseSdk } from '../types';
import { registerAurora } from './aurora';
import { registerHelp } from './help';
import { registerLocationShare } from './locationShare';
import { registerPlaces } from './places';
import { registerRoutes } from './routes';
import { registerWeather } from './weather';

/**
 * Day of: help requests with shared locations, place search and routes for
 * the trip map, and the weather at a trip's places,
 * with the northern lights (docs/06-architecture.md#maps-places--weather). The calendar feed comes later.
 */
export function registerDayOf(Parse: ParseSdk, deps: CloudDeps) {
  registerHelp(Parse, deps);
  registerLocationShare(Parse, deps);
  registerPlaces(Parse, deps);
  registerRoutes(Parse, deps);
  registerWeather(Parse, deps);
  registerAurora(Parse, deps);
}
