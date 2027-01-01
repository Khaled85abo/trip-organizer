import { clp } from './clp';
import { pointer } from './fields';
import type { SchemaModule } from './modules';

/**
 * People at home (docs/plans/people-at-home.md). All three are closed to every
 * client, organizers too: the member reads their own through `myHome`, and
 * those at home get what `FollowView` holds. Deleted three days after the
 * trip, or the member's last journey (`purgeHome`).
 */
export const atHomeSchema: SchemaModule = {
  definitions: [
    {
      // One per member: what they show, the journeys they added, and what they tapped.
      className: 'HomeJourney',
      fields: {
        trip: pointer('Trip', true),
        tripMember: pointer('TripMember', true),
        /** `{ [legId]: boolean }`: where the member's switch differs from the rule (D4). */
        shown: { type: 'Object' },
        /** `OwnJourney[]`: journeys that are not in the trip's plan (D5). */
        own: { type: 'Array' },
        /** `{ [legId]: { onboardAt?, arrivedAt? } }`. */
        said: { type: 'Object' },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: clp({}),
    },
    {
      // A link for one person or couple. `seed` with the server's secret gives the token.
      className: 'HomeLink',
      fields: {
        trip: pointer('Trip', true),
        tripMember: pointer('TripMember', true),
        name: { type: 'String', required: true },
        locale: { type: 'String', required: true },
        seed: { type: 'String', required: true },
        tokenHash: { type: 'String', required: true },
      },
      indexes: { tripMember_1: { _p_tripMember: 1 } },
      classLevelPermissions: clp({}),
    },
    {
      // Somebody who asked for emails on a link's page. Until they say yes on the page of the
      // first email (`asked`), nothing else is sent, and MongoDB deletes the row after two days.
      className: 'HomeEmail',
      fields: {
        trip: pointer('Trip', true),
        tripMember: pointer('TripMember', true),
        link: pointer('HomeLink', true),
        email: { type: 'String', required: true },
        locale: { type: 'String', required: true },
        timeZone: { type: 'String', required: true },
        status: { type: 'String', required: true },
        seed: { type: 'String', required: true },
        tokenHash: { type: 'String', required: true },
        askedAt: { type: 'Date', required: true },
        asks: { type: 'Number', required: true },
        confirmedAt: { type: 'Date' },
        /** `{ [legId]: { soon?, arrived?, changes? } }`: what was sent, claimed before it goes. */
        told: { type: 'Object' },
        purgeAt: { type: 'Date' },
      },
      indexes: {
        link_1: { _p_link: 1 },
        status_1: { status: 1 },
        tripMember_1: { _p_tripMember: 1 },
      },
      classLevelPermissions: clp({}),
    },
  ],
  unique: [
    { collection: 'HomeJourney', keys: { _p_tripMember: 1 }, name: 'unique_member' },
    { collection: 'HomeLink', keys: { tokenHash: 1 }, name: 'unique_token' },
    { collection: 'HomeEmail', keys: { tokenHash: 1 }, name: 'unique_token' },
    { collection: 'HomeEmail', keys: { _p_link: 1, email: 1 }, name: 'unique_address' },
  ],
  ttl: [{ collection: 'HomeEmail', field: 'purgeAt', name: 'ttl_purgeAt' }],
};
