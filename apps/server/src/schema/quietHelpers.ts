import { authenticated, clp } from './clp';
import { pointer, readOnly } from './fields';
import type { SchemaModule } from './modules';

/**
 * The quiet helpers (docs/plans/quiet-helpers.md). Clients read through
 * queries, where the ACL decides; every write goes through a Cloud function.
 */
export const quietHelpersSchema: SchemaModule = {
  definitions: [
    {
      // A member sits a step out (I20). Read by the member and the organizers.
      // The reason may reveal health: no query returns it, only the audited
      // `sittingOut`, and the row goes with the trip's health data (`purgeAt`).
      className: 'StepSkip',
      fields: {
        trip: pointer('Trip', true),
        activity: pointer('Activity', true),
        tripMember: pointer('TripMember', true),
        reason: { type: 'String' },
        at: { type: 'Date', required: true },
        purgeAt: { type: 'Date', required: true },
      },
      indexes: { trip_activity: { _p_trip: 1, _p_activity: 1 } },
      classLevelPermissions: clp({
        find: authenticated,
        count: authenticated,
        get: authenticated,
        protectedFields: { '*': ['reason'] },
      }),
    },
    {
      // "How are you holding up?" (I20): asked by an organizer, once a day.
      className: 'MoodAsk',
      fields: {
        trip: pointer('Trip', true),
        askedBy: pointer('TripMember', true),
        askedByName: { type: 'String', required: true },
        /** The trip and its day: a unique index keeps it to one a day. */
        key: { type: 'String', required: true },
        closesAt: { type: 'Date', required: true },
        purgeAt: { type: 'Date', required: true },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: readOnly,
    },
    {
      // A member's answer: read by that member alone. Organizers get counts and
      // the names of those who want to talk from `moodReport`, never a face.
      className: 'MoodAnswer',
      fields: {
        trip: pointer('Trip', true),
        ask: pointer('MoodAsk', true),
        tripMember: pointer('TripMember', true),
        mood: { type: 'String', required: true },
        talk: { type: 'Boolean', required: true },
        at: { type: 'Date', required: true },
        purgeAt: { type: 'Date', required: true },
      },
      indexes: { ask_1: { _p_ask: 1 } },
      classLevelPermissions: readOnly,
    },
    {
      // A question the organizers answered once for everyone (I8). Read by the
      // trip's members; never says who asked.
      className: 'TripQuestion',
      fields: {
        trip: pointer('Trip', true),
        activity: pointer('Activity'),
        question: { type: 'String', required: true },
        answer: { type: 'String', required: true },
        createdBy: pointer('TripMember', true),
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: readOnly,
    },
    {
      // What an organizer put behind a door of the advent calendar (I1). Master
      // only: `tripDoors` gives members the doors whose day has come.
      className: 'TripDoor',
      fields: {
        trip: pointer('Trip', true),
        daysLeft: { type: 'Number', required: true },
        kind: { type: 'String', required: true },
        text: { type: 'String' },
        tripMember: pointer('TripMember'),
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: clp({}),
    },
  ],
  readable: ['StepSkip', 'MoodAsk', 'MoodAnswer', 'TripQuestion'],
  live: ['StepSkip', 'MoodAsk', 'TripQuestion'],
  unique: [
    {
      collection: 'StepSkip',
      keys: { _p_activity: 1, _p_tripMember: 1 },
      name: 'unique_member',
    },
    { collection: 'MoodAsk', keys: { key: 1 }, name: 'unique_day' },
    { collection: 'MoodAnswer', keys: { _p_ask: 1, _p_tripMember: 1 }, name: 'unique_member' },
    { collection: 'TripDoor', keys: { _p_trip: 1, daysLeft: 1 }, name: 'unique_door' },
  ],
  ttl: [
    { collection: 'StepSkip', field: 'purgeAt', name: 'ttl_purgeAt' },
    { collection: 'MoodAsk', field: 'purgeAt', name: 'ttl_purgeAt' },
    { collection: 'MoodAnswer', field: 'purgeAt', name: 'ttl_purgeAt' },
  ],
};
