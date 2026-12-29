import { createHash, randomBytes } from 'node:crypto';
import { isOrganizerRole, tripRoleName, type TripMemberRole } from '@trip-organizer/shared';
import { forbidden, invalid } from './errors';
import type { ParseSdk } from './types';

/**
 * Shared Cloud Code helpers. Cloud functions run with the master key for
 * writes, so every function must establish who is calling and what they may
 * do before touching data. These helpers are that check.
 */
export type ParseObject = InstanceType<ParseSdk['Object']>;
export type ParseUser = InstanceType<ParseSdk['User']>;

export const master = { useMasterKey: true } as const;

/**
 * Every row a query matches, a page at a time (Parse answers at most 1000 per
 * request): for removals that must not stop at the first page
 * (docs/plans/security-review-2.md, S32).
 */
export async function findAll(
  query: InstanceType<ParseSdk['Query']>,
  page = 1000,
): Promise<ParseObject[]> {
  const rows: ParseObject[] = [];
  for (;;) {
    const q = query.ascending('objectId').limit(page);
    if (rows.length) q.greaterThan('objectId', rows[rows.length - 1]!.id);
    const found = (await q.find(master)) as ParseObject[];
    rows.push(...found);
    if (found.length < page) return rows;
  }
}

/**
 * One at a time per key, in this process: `await lock(key)` waits for the
 * holders before it and returns the release. For write-then-check capacity
 * (slots, RSVPs): two bookings at once could each check before the other's
 * write was visible, and both be kept (docs/plans/security-review-2.md, S42).
 */
export function keyedLock() {
  const tails = new Map<string, Promise<void>>();
  return async (key: string): Promise<() => void> => {
    const before = tails.get(key) ?? Promise.resolve();
    let release!: () => void;
    const mine = new Promise<void>((resolve) => (release = resolve));
    const tail = before.then(() => mine);
    tails.set(key, tail);
    await before;
    return () => {
      release();
      if (tails.get(key) === tail) tails.delete(key);
    };
  };
}

/** `fn` over `items`, at most `limit` at a time, results in order. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return results;
}

export function requireUser(Parse: ParseSdk, user: ParseUser | undefined): ParseUser {
  if (!user) throw new Parse.Error(Parse.Error.INVALID_SESSION_TOKEN, 'Sign in first.');
  return user;
}

export interface TripAccess {
  trip: ParseObject;
  member: ParseObject;
  role: TripMemberRole;
  isOrganizer: boolean;
}

/**
 * Loads a trip and the caller's membership. Someone outside the trip gets the
 * same answer as for a trip that does not exist, so ids cannot be probed.
 */
export async function tripAccess(
  Parse: ParseSdk,
  tripId: string,
  user: ParseUser,
): Promise<TripAccess> {
  const notFound = () => new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Trip not found.');
  const trip = await new Parse.Query('Trip').get(tripId, master).catch(() => null);
  if (!trip) throw notFound();
  const member = await new Parse.Query('TripMember')
    .equalTo('trip', trip)
    .equalTo('user', user)
    .first(master);
  if (!member) throw notFound();
  const role = member.get('role') as TripMemberRole;
  return { trip, member, role, isOrganizer: isOrganizerRole(role) };
}

export async function organizerAccess(
  Parse: ParseSdk,
  tripId: string,
  user: ParseUser,
): Promise<TripAccess> {
  const access = await tripAccess(Parse, tripId, user);
  if (!access.isOrganizer) throw forbidden('Only organizers can do that.');
  return access;
}

/** Loads an object of a trip-scoped class and checks the caller's access to its trip. */
/**
 * An archived trip is a keepsake (docs/04-features.md#archive-and-memories):
 * members can still add photos and videos and read everything, but plans,
 * answers, invitations, partner links, help and shared locations are closed.
 */
export function assertWritable(trip: ParseObject) {
  if (trip.get('status') === 'archived') throw invalid('TRIP_ARCHIVED');
}

export async function objectAccess(
  Parse: ParseSdk,
  className: string,
  objectId: string,
  user: ParseUser,
): Promise<TripAccess & { object: ParseObject }> {
  const object = await new Parse.Query(className).get(objectId, master).catch(() => null);
  const trip = object?.get('trip') as ParseObject | undefined;
  if (!object || !trip?.id)
    throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, `${className} not found.`);
  return { ...(await tripAccess(Parse, trip.id, user)), object };
}

/** Read for the trip's members, write for its organizers. */
export function tripAcl(Parse: ParseSdk, tripId: string) {
  const acl = new Parse.ACL();
  acl.setRoleReadAccess(tripRoleName(tripId, 'members'), true);
  acl.setRoleWriteAccess(tripRoleName(tripId, 'organizers'), true);
  return acl;
}

/** Read for organizers only. */
export function organizersAcl(Parse: ParseSdk, tripId: string) {
  const acl = new Parse.ACL();
  acl.setRoleReadAccess(tripRoleName(tripId, 'organizers'), true);
  return acl;
}

/** Read for one member's user (if any) and the trip's organizers. */
export function memberPrivateAcl(Parse: ParseSdk, tripId: string, user: ParseUser | undefined) {
  const acl = organizersAcl(Parse, tripId);
  if (user) acl.setReadAccess(user, true);
  return acl;
}

/** Read for one user only. */
export function userOnlyAcl(Parse: ParseSdk, user: ParseUser) {
  const acl = new Parse.ACL();
  acl.setReadAccess(user, true);
  return acl;
}

/** A 256-bit random token for a link, and the SHA-256 hash that is stored instead. */
export function newLinkToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Hashes an IP address for the audit log: enough to spot a pattern, not to identify. */
export function hashIp(ip: string | undefined, salt: string): string | undefined {
  if (!ip) return undefined;
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 16);
}

/** The members of a trip who are travelling (RSVP is not "no"). */
export async function travellingMembers(Parse: ParseSdk, trip: ParseObject) {
  return new Parse.Query('TripMember')
    .equalTo('trip', trip)
    .notEqualTo('rsvp', 'no')
    .limit(1000)
    .find(master);
}

/** The members who sit a step out (docs/plans/quiet-helpers.md, section 2), by member id. */
export async function skippersOf(Parse: ParseSdk, activity: ParseObject): Promise<Set<string>> {
  const rows = await findAll(new Parse.Query('StepSkip').equalTo('activity', activity));
  return new Set(rows.map((r) => (r.get('tripMember') as ParseObject).id!));
}

/** Every step sat out on a trip: `has(memberId, activityId)`, for counting many steps at once. */
export async function skippedSteps(Parse: ParseSdk, trip: ParseObject) {
  const rows = await findAll(new Parse.Query('StepSkip').equalTo('trip', trip));
  const keys = new Set(
    rows.map(
      (r) => `${(r.get('tripMember') as ParseObject).id}:${(r.get('activity') as ParseObject).id}`,
    ),
  );
  return {
    has: (memberId: string, activityId: string | undefined) =>
      activityId !== undefined && keys.has(`${memberId}:${activityId}`),
  };
}

/**
 * Who a step's news is for: everyone travelling, or, for an opt-in step, those
 * who said yes (`attending`: a restaurant's live news) or have not said no
 * (`notDeclined`: changes to the plan, which may still matter to the undecided).
 * Someone sitting the step out is not attending, and still hears of changes:
 * a step that moves may suit them again.
 */
export async function stepAudience(
  Parse: ParseSdk,
  trip: ParseObject,
  activity: ParseObject,
  who: 'attending' | 'notDeclined',
): Promise<ParseObject[]> {
  let travelling = await travellingMembers(Parse, trip);
  if (who === 'attending') {
    const out = await skippersOf(Parse, activity);
    if (out.size) travelling = travelling.filter((m) => !out.has(m.id!));
  }
  if (activity.get('participation') !== 'opt_in') return travelling;
  const rsvp = await new Parse.Query('Action')
    .equalTo('activity', activity)
    .equalTo('moduleKey', 'rsvp')
    .first(master);
  if (!rsvp) return travelling;
  const answers = await findAll(new Parse.Query('ActionResponse').equalTo('action', rsvp));
  const answer = new Map(
    answers.map((r) => [
      (r.get('subject') as ParseObject).id,
      (r.get('value') as { answer?: string } | undefined)?.answer,
    ]),
  );
  return travelling.filter((m) =>
    who === 'attending' ? answer.get(m.id) === 'yes' : answer.get(m.id) !== 'no',
  );
}

export async function organizerUsers(Parse: ParseSdk, trip: ParseObject): Promise<ParseUser[]> {
  const rows = await new Parse.Query('TripMember')
    .equalTo('trip', trip)
    .containedIn('role', ['owner', 'co_organizer'])
    .include('user')
    .limit(1000)
    .find(master);
  return rows.map((r) => r.get('user') as ParseUser | undefined).filter(Boolean) as ParseUser[];
}

/** The first word of a member's display name: what other members see of them. */
export function firstNameOf(member: ParseObject, fallback = 'A member'): string {
  const name = (member.get('displayName') as string | undefined)?.trim();
  return name?.split(/\s+/)[0] || fallback;
}

/** Writes an audit entry. Never fails the operation it records. */
export async function audit(
  Parse: ParseSdk,
  entry: {
    trip?: ParseObject;
    actorType: 'user' | 'partner' | 'system' | 'admin';
    actor?: string;
    action: string;
    target?: string;
    ipHash?: string;
  },
) {
  const log = new Parse.Object('AuditLog');
  log.set({ ...entry, at: new Date() });
  log.setACL(new Parse.ACL());
  await log.save(null, master).catch(() => undefined);
}
