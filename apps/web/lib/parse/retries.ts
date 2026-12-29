import { isConnectionError } from '@/lib/pwa/connection';
import { isNotFound, isSessionExpired } from './client';

/** How often a question that failed is asked again: after 1 second, then 2, 4 and so on. */
export function retriesFor(error: unknown): number {
  if (isSessionExpired(error)) return 0;
  // Lost connections keep trying: TanStack pauses the retries while offline,
  // so what is on screen stays instead of turning into an error.
  if (isConnectionError(error)) return 6;
  // Parse Server remembers a member's roles for five seconds, so a trip joined a
  // moment ago can be missing that long: the third try, after seven, finds it.
  if (isNotFound(error)) return 3;
  return 2;
}
