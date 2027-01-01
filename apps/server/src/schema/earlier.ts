import { clp } from './clp';
import { pointer } from './fields';
import type { SchemaModule } from './modules';

/** What organizers write down for the next time (docs/plans/close-at-hand.md, section 6). */
export const earlierSchema: SchemaModule = {
  definitions: [
    {
      // Master only: `notesFromBefore` gives it to the organizers of the trip it was
      // written in. Who wrote it is not kept.
      className: 'StepNote',
      fields: {
        trip: pointer('Trip', true),
        activity: pointer('Activity', true),
        text: { type: 'String', required: true },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: clp({}),
    },
  ],
  unique: [{ collection: 'StepNote', keys: { _p_activity: 1 }, name: 'unique_activity' }],
};
