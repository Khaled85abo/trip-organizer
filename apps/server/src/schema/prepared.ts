import { clp } from './clp';
import { pointer } from './fields';
import type { SchemaModule } from './modules';

/**
 * Well prepared, well kept (docs/plans/well-prepared.md). Clients read through
 * queries, where the ACL decides; every write goes through a Cloud function.
 */
export const preparedSchema: SchemaModule = {
  definitions: [
    {
      // Master only: what the server asked for once, for everyone: the European Central
      // Bank's rates (I3) and the forecast of northern lights (I40), one row each.
      className: 'RateCache',
      fields: {
        key: { type: 'String', required: true },
        /** `ExchangeRates` or `AuroraForecast` */
        data: { type: 'Object', required: true },
        fetchedAt: { type: 'Date', required: true },
      },
      classLevelPermissions: clp({}),
    },
    {
      // Master only: one question to several venues (I12). `venueRequests` gives it to organizers.
      className: 'VenueRequest',
      fields: {
        trip: pointer('Trip', true),
        activity: pointer('Activity'),
        title: { type: 'String', required: true },
        startAt: { type: 'Date', required: true },
        people: { type: 'Number', required: true },
        /** `VenueMoney` */
        budget: { type: 'Object' },
        wishes: { type: 'String' },
        withNeeds: { type: 'Boolean' },
        /** The organizer's name, email and phone, as the venues see them. */
        contact: { type: 'Object' },
        /** `open`, `chosen` or `closed` */
        state: { type: 'String', required: true },
        chosenAsk: pointer('VenueAsk'),
        createdBy: pointer('_User'),
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: clp({}),
    },
    {
      // Master only: one venue's link and answer.
      className: 'VenueAsk',
      fields: {
        trip: pointer('Trip', true),
        request: pointer('VenueRequest', true),
        name: { type: 'String', required: true },
        email: { type: 'String', required: true },
        locale: { type: 'String', required: true },
        /** As the organizer wrote them down. */
        order: { type: 'Number', required: true },
        tokenHash: { type: 'String', required: true },
        emailed: { type: 'Boolean' },
        openedAt: { type: 'Date' },
        /** `VenueAnswer` */
        answer: { type: 'Object' },
        answeredAt: { type: 'Date' },
      },
      indexes: { request_1: { _p_request: 1 }, trip_1: { _p_trip: 1 } },
      classLevelPermissions: clp({}),
    },
    {
      // Master only: the code on one badge, wristband or luggage tag (I22).
      className: 'TripTag',
      fields: {
        trip: pointer('Trip', true),
        tripMember: pointer('TripMember', true),
        /** `TagKind` */
        kind: { type: 'String', required: true },
        /** Kept as it is, so that a tag can be printed again: it opens a call button, nothing else. */
        token: { type: 'String', required: true },
        createdBy: pointer('_User'),
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: clp({}),
    },
    {
      // Master only: one count of the group. `rollCall` gives it to organizers and group guides.
      className: 'RollCall',
      fields: {
        trip: pointer('Trip', true),
        activity: pointer('Activity'),
        /** The trip's own date: one finished count is kept for each. */
        day: { type: 'String', required: true },
        startedByName: { type: 'String' },
        endedAt: { type: 'Date' },
        /** The trip's id while it is open: one open count at a time. */
        openTrip: { type: 'String' },
        /** `{ [memberId]: { here, at, by } }`: each member's last tick, set one by one. */
        ticks: { type: 'Object' },
        /** Who was expected, as it ended. */
        expected: { type: 'Array' },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: clp({}),
    },
    {
      // Master only: a member's line about a day (I29). `tripBook` gives it to the group from the last evening on.
      className: 'DayLine',
      fields: {
        trip: pointer('Trip', true),
        tripMember: pointer('TripMember', true),
        /** The trip's own date. */
        day: { type: 'String', required: true },
        /** `BookQuestion` it answers */
        question: { type: 'String', required: true },
        text: { type: 'String', required: true },
        named: { type: 'Boolean' },
        /** The organizers left it out. */
        out: { type: 'Boolean' },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: clp({}),
    },
  ],
  unique: [
    {
      collection: 'DayLine',
      keys: { _p_tripMember: 1, day: 1 },
      name: 'unique_member_day',
    },
    { collection: 'TripTag', keys: { token: 1 }, name: 'unique_token' },
    {
      collection: 'TripTag',
      keys: { _p_tripMember: 1, kind: 1 },
      name: 'unique_member_kind',
    },
    {
      collection: 'RollCall',
      keys: { openTrip: 1 },
      name: 'unique_openTrip',
      partialOn: 'openTrip',
    },
    { collection: 'RateCache', keys: { key: 1 }, name: 'unique_key' },
    { collection: 'VenueAsk', keys: { tokenHash: 1 }, name: 'unique_tokenHash' },
  ],
};
