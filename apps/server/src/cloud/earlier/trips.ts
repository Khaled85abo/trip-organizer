import type { ParseObject, ParseUser } from '../context';
import { master } from '../context';
import type { ParseSdk } from '../types';

/** More trips than anyone looks back over. */
const MAX_TRIPS = 50;

/**
 * The other trips this user organizes, the latest first. Whoever stops being
 * an organizer of a trip no longer sees what it remembers.
 */
export async function earlierTrips(
  Parse: ParseSdk,
  user: ParseUser,
  trip: ParseObject,
): Promise<ParseObject[]> {
  const rows = await new Parse.Query('TripMember')
    .equalTo('user', user)
    .containedIn('role', ['owner', 'co_organizer'])
    .notEqualTo('trip', trip)
    .include('trip')
    .limit(1000)
    .find(master);
  return rows
    .map((row) => row.get('trip') as ParseObject | undefined)
    .filter((t): t is ParseObject => Boolean(t?.get('startDate')))
    .sort((a, b) => +(b.get('startDate') as Date) - +(a.get('startDate') as Date))
    .slice(0, MAX_TRIPS);
}
