import { authenticated, clp } from './clp';
import { pointer, readOnly } from './fields';
import type { SchemaModule } from './modules';

/**
 * The shared moments (docs/plans/shared-moments.md). Clients read through
 * queries, where the ACL decides; every write goes through a Cloud function.
 */
export const sharedMomentsSchema: SchemaModule = {
  definitions: [
    {
      // What a step's place is (I27): the start of its Wikipedia article in the
      // app's languages, copied once, and the organizers' own line.
      className: 'PlaceStory',
      fields: {
        trip: pointer('Trip', true),
        activity: pointer('Activity', true),
        wikidataId: { type: 'String' },
        /** `StoryTexts`: title, text and address by language. */
        texts: { type: 'Object' },
        /** `BuiltYear` */
        built: { type: 'Object' },
        /** Wikipedia was busy: something is missing that an organizer can fetch again. */
        incomplete: { type: 'Boolean' },
        note: { type: 'String' },
        /** Where the step was when the story was added: a step that moves away leaves it. */
        geo: { type: 'Object' },
        image: { type: 'Object' },
        /** The picture without its storage keys: what clients read (`image` is protected). */
        imageInfo: { type: 'Object' },
        /** `StoryCredit` */
        credit: { type: 'Object' },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: clp({
        find: authenticated,
        count: authenticated,
        get: authenticated,
        protectedFields: { '*': ['image'] },
      }),
    },
    {
      // A place a member put on the group's map (I26).
      className: 'MapPin',
      fields: {
        trip: pointer('Trip', true),
        tripMember: pointer('TripMember', true),
        /** `GeoPoint` */
        geo: { type: 'Object', required: true },
        text: { type: 'String', required: true },
        /** An ordinary photo of the wall: hidden or removed there, it is gone here too. */
        photo: pointer('Photo'),
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: readOnly,
    },
    {
      // A member asks the kitchen to keep their meal (I32). It may reveal
      // belief, so only that member reads the row: organizers and the kitchen
      // get a number, and the row goes with the trip's health data.
      className: 'MealKeep',
      fields: {
        trip: pointer('Trip', true),
        activity: pointer('Activity', true),
        tripMember: pointer('TripMember', true),
        purgeAt: { type: 'Date', required: true },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: readOnly,
    },
    {
      // A TV or a projector that shows the trip without signing in (I13).
      // Organizers read the row; its links and number are only kept as hashes.
      className: 'BigScreen',
      fields: {
        trip: pointer('Trip', true),
        name: { type: 'String', required: true },
        /** `BigScreenMode` */
        mode: { type: 'String', required: true },
        tokenHashes: { type: 'Array' },
        codeHash: { type: 'String' },
        codeExpiresAt: { type: 'Date' },
        /** When a screen last asked, to the minute. */
        lastSeenAt: { type: 'Date' },
      },
      indexes: { trip_1: { _p_trip: 1 }, token_1: { tokenHashes: 1 } },
      classLevelPermissions: clp({
        find: authenticated,
        count: authenticated,
        get: authenticated,
        protectedFields: { '*': ['tokenHashes', 'codeHash', 'codeExpiresAt'] },
      }),
    },
    {
      // What the phones do together right now (I25): one row a trip, written
      // over by the next start and gone soon after it ended.
      className: 'SyncMoment',
      fields: {
        trip: pointer('Trip', true),
        /** `SyncMomentKind` */
        kind: { type: 'String', required: true },
        text: { type: 'String' },
        startAt: { type: 'Date', required: true },
        endsAt: { type: 'Date', required: true },
        purgeAt: { type: 'Date', required: true },
      },
      classLevelPermissions: readOnly,
    },
    {
      // A note in the trip's time capsule (I30). No client reads the row, its
      // author included: `capsule` gives out what may be seen when it may.
      className: 'CapsuleNote',
      fields: {
        trip: pointer('Trip', true),
        tripMember: pointer('TripMember', true),
        /** `CapsuleAudience` */
        audience: { type: 'String', required: true },
        text: { type: 'String', required: true },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: clp({}),
    },
  ],
  readable: ['PlaceStory', 'MapPin', 'MealKeep', 'BigScreen', 'SyncMoment'],
  live: ['PlaceStory', 'MapPin', 'BigScreen', 'SyncMoment'],
  unique: [
    { collection: 'PlaceStory', keys: { _p_activity: 1 }, name: 'unique_activity' },
    { collection: 'SyncMoment', keys: { _p_trip: 1 }, name: 'unique_trip' },
    {
      collection: 'CapsuleNote',
      keys: { _p_tripMember: 1, audience: 1 },
      name: 'unique_member_audience',
    },
    {
      collection: 'MealKeep',
      keys: { _p_activity: 1, _p_tripMember: 1 },
      name: 'unique_member',
    },
  ],
  ttl: [
    { collection: 'MealKeep', field: 'purgeAt', name: 'ttl_purgeAt' },
    { collection: 'SyncMoment', field: 'purgeAt', name: 'ttl_purgeAt' },
  ],
};
