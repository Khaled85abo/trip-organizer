import { clp } from './clp';
import { pointer } from './fields';
import type { SchemaModule } from './modules';

/** Planning as a game (docs/plans/playful-planning.md). */
export const playfulSchema: SchemaModule = {
  definitions: [
    {
      // The activities a member put a heart on. Closed to every client, the
      // organizers' too: `tripWishes` gives counts, and one's own.
      className: 'Wish',
      fields: {
        trip: pointer('Trip', true),
        tripMember: pointer('TripMember', true),
        /** Ids of kinds of step (`isWishKind`). */
        kinds: { type: 'Array', required: true },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: clp({}),
    },
  ],
  unique: [{ collection: 'Wish', keys: { _p_tripMember: 1 }, name: 'unique_member' }],
};
