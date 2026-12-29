import { authenticated, clp } from './clp';
import { pointer, readOnly } from './fields';
import type { SchemaModule } from './modules';

/**
 * The day's companions (docs/plans/day-companions.md). Clients read through
 * queries, where the ACL decides; every write goes through a Cloud function.
 *
 * `MealCheck`: after a meal, a member with dietary needs says whether their
 * meal was right (I17). The line is health data: readable by the member and
 * the organizers only, and MongoDB deletes the row with the trip's other
 * health data (`purgeAt`: the trip's end plus its retention days). The
 * kitchen's link only ever sees a count.
 *
 * `PackingItem`: what the group needs once, claimed by one member (I2).
 *
 * `SafetyCheck` and `SafetyAnswer`: "Are you safe?" (I21).
 */
export const companionsSchema: SchemaModule = {
  definitions: [
    {
      className: 'MealCheck',
      fields: {
        trip: pointer('Trip', true),
        activity: pointer('Activity', true),
        tripMember: pointer('TripMember', true),
        ok: { type: 'Boolean', required: true },
        note: { type: 'String' },
        at: { type: 'Date', required: true },
        purgeAt: { type: 'Date', required: true },
      },
      indexes: { trip_activity: { _p_trip: 1, _p_activity: 1 } },
      classLevelPermissions: readOnly,
    },
    {
      // A thing the group needs once (a speaker, the first-aid kit), listed by
      // an organizer and claimed by one member (I2). Read by the trip's members.
      className: 'PackingItem',
      fields: {
        trip: pointer('Trip', true),
        title: { type: 'String', required: true },
        createdBy: pointer('TripMember', true),
        claimedBy: pointer('TripMember'),
        /** The claimer's first name, so members read it without the member row. */
        claimedName: { type: 'String' },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: readOnly,
    },
    {
      // "Are you safe?" sent to everyone (I21). Read by the trip's members, so
      // every phone sees an open check; one is open per trip at a time.
      className: 'SafetyCheck',
      fields: {
        trip: pointer('Trip', true),
        startedBy: pointer('TripMember', true),
        startedByName: { type: 'String', required: true },
        message: { type: 'String' },
        status: { type: 'String', required: true },
        /** The trip's id while the check is open: a unique index keeps one open per trip. */
        openTrip: { type: 'String' },
        closedAt: { type: 'Date' },
        purgeAt: { type: 'Date', required: true },
      },
      indexes: { trip_status: { _p_trip: 1, status: 1 } },
      classLevelPermissions: readOnly,
    },
    {
      // A member's answer: read by the member, the organizers and the guides.
      // Deleted with its check, two days after it closes.
      className: 'SafetyAnswer',
      fields: {
        trip: pointer('Trip', true),
        check: pointer('SafetyCheck', true),
        tripMember: pointer('TripMember', true),
        name: { type: 'String', required: true },
        answer: { type: 'String', required: true },
        at: { type: 'Date', required: true },
        helpRequest: pointer('HelpRequest'),
        purgeAt: { type: 'Date', required: true },
      },
      indexes: { check_1: { _p_check: 1 } },
      classLevelPermissions: readOnly,
    },
    {
      // A step pressed into the member's passport (I24). Belongs to the user
      // alone: across trips it makes the lifetime passport, kept with the archive.
      className: 'PassportStamp',
      fields: {
        user: pointer('_User', true),
        trip: pointer('Trip', true),
        activity: pointer('Activity', true),
        /** The step's illustration, title, place and country when it was stamped. */
        art: { type: 'String', required: true },
        title: { type: 'Object', required: true },
        place: { type: 'String' },
        country: { type: 'String' },
        tripTitle: { type: 'Object', required: true },
        destination: { type: 'String' },
        /** `aurora`, `first`: rare stamps. */
        rare: { type: 'String' },
        source: { type: 'String', required: true },
        at: { type: 'Date', required: true },
      },
      indexes: { user_at: { _p_user: 1, at: -1 } },
      classLevelPermissions: readOnly,
    },
    {
      // A painted postcard (I28): the member's own, read by them alone; the
      // recipient opens it through a link whose token is stored only as a hash.
      // Deleted at `purgeAt` (a day after the link expires) unless kept.
      className: 'Postcard',
      fields: {
        user: pointer('_User', true),
        trip: pointer('Trip', true),
        activity: pointer('Activity', true),
        senderName: { type: 'String', required: true },
        message: { type: 'String', required: true },
        art: { type: 'String', required: true },
        city: { type: 'String', required: true },
        place: { type: 'String' },
        date: { type: 'String', required: true },
        themeId: { type: 'String', required: true },
        plate: { type: 'String' },
        sceneSet: pointer('SceneSet'),
        photo: pointer('Photo'),
        tokenHash: { type: 'String', required: true },
        expiresAt: { type: 'Date', required: true },
        kept: { type: 'Boolean', defaultValue: false },
        purgeAt: { type: 'Date' },
      },
      indexes: { user_1: { _p_user: 1 } },
      classLevelPermissions: clp({
        find: authenticated,
        count: authenticated,
        get: authenticated,
        protectedFields: { '*': ['tokenHash'] },
      }),
    },
    {
      // Master only: a country's public holidays for a year, from Nager.Date (I6).
      className: 'HolidayCache',
      fields: {
        key: { type: 'String', required: true },
        data: { type: 'Array', required: true },
        fetchedAt: { type: 'Date', required: true },
        purgeAt: { type: 'Date', required: true },
      },
      classLevelPermissions: clp({}),
    },
  ],
  readable: [
    'MealCheck',
    'PackingItem',
    'SafetyCheck',
    'SafetyAnswer',
    'PassportStamp',
    'Postcard',
  ],
  live: ['PackingItem', 'SafetyCheck', 'SafetyAnswer'],
  unique: [
    {
      collection: 'MealCheck',
      keys: { _p_activity: 1, _p_tripMember: 1 },
      name: 'unique_member',
    },
    {
      collection: 'SafetyAnswer',
      keys: { _p_check: 1, _p_tripMember: 1 },
      name: 'unique_member',
    },
    { collection: 'HolidayCache', keys: { key: 1 }, name: 'unique_key' },
    {
      collection: 'SafetyCheck',
      keys: { openTrip: 1 },
      name: 'unique_open',
      partialOn: 'openTrip',
    },
    { collection: 'PassportStamp', keys: { _p_user: 1, _p_activity: 1 }, name: 'unique_stamp' },
    { collection: 'Postcard', keys: { tokenHash: 1 }, name: 'unique_token' },
  ],
  ttl: [
    { collection: 'MealCheck', field: 'purgeAt', name: 'ttl_purgeAt' },
    { collection: 'SafetyCheck', field: 'purgeAt', name: 'ttl_purgeAt' },
    { collection: 'SafetyAnswer', field: 'purgeAt', name: 'ttl_purgeAt' },
    { collection: 'HolidayCache', field: 'purgeAt', name: 'ttl_purgeAt' },
    { collection: 'Postcard', field: 'purgeAt', name: 'ttl_purgeAt' },
  ],
};
