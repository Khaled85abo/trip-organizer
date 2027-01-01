import { pointer, readOnly } from './fields';
import type { SchemaModule } from './modules';

/**
 * In good company (docs/plans/in-good-company.md). Clients read through
 * queries, where the ACL decides; every write goes through a Cloud function.
 */
export const companySchema: SchemaModule = {
  definitions: [
    {
      // A song somebody wants on the way (I39): typed by hand, nothing is fetched.
      className: 'Song',
      fields: {
        trip: pointer('Trip', true),
        tripMember: pointer('TripMember', true),
        title: { type: 'String', required: true },
        artist: { type: 'String' },
        note: { type: 'String' },
        /** The ids of the members who said *me too*, whoever added it included. */
        hearts: { type: 'Array' },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: readOnly,
    },
    {
      // A receipt the organizers pay back (I42), read by its member and the organizers.
      className: 'Receipt',
      fields: {
        trip: pointer('Trip', true),
        tripMember: pointer('TripMember', true),
        /** Counts up within the trip: ties finance's list to the pictures. */
        number: { type: 'Number', required: true },
        /** The photo or the PDF (`StoredFile`); clients read `fileInfo`. */
        file: { type: 'Object' },
        fileInfo: { type: 'Object' },
        amount: { type: 'Number', required: true },
        currency: { type: 'String', required: true },
        what: { type: 'String', required: true },
        /** The day on the receipt, `YYYY-MM-DD`. */
        day: { type: 'String', required: true },
        note: { type: 'String' },
        /** `sent`, `approved`, `declined` or `paid` (`receiptStatuses`). */
        status: { type: 'String', required: true },
        /** Why it was declined. */
        reason: { type: 'String' },
        decidedBy: pointer('TripMember'),
        decidedAt: { type: 'Date' },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: { ...readOnly, protectedFields: { '*': ['file'] } },
    },
  ],
  readable: ['Song', 'Receipt'],
  live: ['Song', 'Receipt'],
  unique: [{ collection: 'Receipt', keys: { _p_trip: 1, number: 1 }, name: 'unique_number' }],
};
