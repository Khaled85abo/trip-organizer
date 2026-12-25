import { liveQueryClasses } from '../schema';
import { tripAccess } from './context';
import type { ParseSdk } from './types';

/** Classes whose rows belong to one user, who may follow their own (notifications, memberships). */
const OWN_ROWS = new Set(['Notification', 'TripMember']);

interface Pointer {
  __type: 'Pointer';
  className: string;
  objectId: string;
}

function isPointerTo(value: unknown, className: string): value is Pointer {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    Object.keys(v).length === 3 &&
    v.__type === 'Pointer' &&
    v.className === className &&
    typeof v.objectId === 'string'
  );
}

/**
 * What a LiveQuery subscription may ask for: exactly the shapes the web app
 * uses (lib/parse/*), nothing else. Every event on a live class is matched
 * against every subscription before ACLs apply, so a subscription with a
 * costly condition (a `$regex`, a nested `$not`) slowed the whole server for
 * everyone (docs/plans/security-review-2.md, S23). Allowed:
 *
 * - `{ trip: <a trip of the caller> }` on any live class but Trip;
 * - `{ objectId: <a trip of the caller> }` on Trip;
 * - `{ user: <the caller> }` on Notification and TripMember.
 *
 * A session is required, and the trip must be one the caller belongs to, so a
 * subscription never even waits for events the caller could not see.
 */
export function registerLiveQueryGuards(Parse: ParseSdk) {
  const refuse = () =>
    new Parse.Error(Parse.Error.INVALID_QUERY, 'This live query is not supported.');

  for (const className of liveQueryClasses) {
    Parse.Cloud.beforeSubscribe(className, async (request) => {
      const user = request.user;
      if (!user) throw new Parse.Error(Parse.Error.INVALID_SESSION_TOKEN, 'Sign in first.');
      // Parse passes the subscription's query; the SDK's types leave it out.
      const { query } = request as unknown as { query: { toJSON(): { where?: unknown } } };
      const where = (query.toJSON().where ?? {}) as Record<string, unknown>;
      const fields = Object.keys(where);
      if (fields.length !== 1) throw refuse();
      const field = fields[0]!;
      const value = where[field];

      if (field === 'user' && OWN_ROWS.has(className)) {
        if (!isPointerTo(value, '_User') || value.objectId !== user.id) throw refuse();
        return;
      }
      if (field === 'objectId' && className === 'Trip') {
        if (typeof value !== 'string') throw refuse();
        await tripAccess(Parse, value, user);
        return;
      }
      if (field === 'trip' && className !== 'Trip') {
        if (!isPointerTo(value, 'Trip')) throw refuse();
        await tripAccess(Parse, value.objectId, user);
        return;
      }
      throw refuse();
    });
  }
}
