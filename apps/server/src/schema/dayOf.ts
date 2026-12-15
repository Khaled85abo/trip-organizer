import { clp } from './clp';
import { pointer, readOnly } from './fields';
import type { SchemaModule } from './modules';

/**
 * Day-of data (docs/06-architecture.md#maps-places--weather).
 *
 * `HelpRequest`: a member asking the trip's guides for help, with a live
 * location while they share one (docs/04-features.md#help-and-location-sharing).
 * The ACL names the member, the organizers role and each group guide; members
 * read it through queries and LiveQuery and change it only through Cloud
 * functions. The location is removed when sharing ends or the request is
 * resolved, and MongoDB deletes the whole request at `purgeAt`, two days after
 * it last changed.
 */
export const dayOfSchema: SchemaModule = {
  definitions: [
    {
      className: 'HelpRequest',
      fields: {
        trip: pointer('Trip', true),
        tripMember: pointer('TripMember', true),
        /** First name at the time of asking, so guides can read it without the member row. */
        name: { type: 'String', required: true },
        kind: { type: 'String', required: true },
        activity: pointer('Activity'),
        message: { type: 'String' },
        phone: { type: 'String' },
        status: { type: 'String', required: true },
        /** `{ lat, lng, accuracy?, at }` while the member shares it. */
        location: { type: 'Object' },
        sharingUntil: { type: 'Date' },
        resolvedAt: { type: 'Date' },
        resolvedBy: pointer('TripMember'),
        purgeAt: { type: 'Date', required: true },
      },
      indexes: { trip_status: { _p_trip: 1, status: 1 } },
      classLevelPermissions: readOnly,
    },
    {
      // A member sharing where they are with the guides, everyone, or chosen
      // members (docs/04-features.md#sharing-a-location). The ACL names exactly
      // that audience. One per member and trip; deleted when sharing stops, and
      // by MongoDB at `purgeAt` (shortly after `sharingUntil`) if nobody stops it.
      className: 'LocationShare',
      fields: {
        trip: pointer('Trip', true),
        tripMember: pointer('TripMember', true),
        /** First name, so the map can label the member without the member row. */
        name: { type: 'String', required: true },
        /** `{ guides, everyone, members: [TripMember ids] }`. */
        audience: { type: 'Object', required: true },
        /** `{ lat, lng, accuracy?, at }`: the latest position only. */
        location: { type: 'Object', required: true },
        sharingUntil: { type: 'Date', required: true },
        purgeAt: { type: 'Date', required: true },
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: readOnly,
    },
    {
      // Master only: the ways the trip map draws between places, from the router
      // and the map's tiles. Holds places, never people; dropped after 60 days.
      className: 'RouteCache',
      fields: {
        key: { type: 'String', required: true },
        by: { type: 'String', required: true },
        points: { type: 'Array' },
        purgeAt: { type: 'Date', required: true },
      },
      classLevelPermissions: clp({}),
    },
    {
      // Weather answers (docs/plans/weather-scenes.md#4-data), master only:
      // `forecast:<zone>:<place>` (refreshed after an hour, kept 6 h for when
      // the provider fails), `recorded:<zone>:<place>:<date>` (a year) and
      // `typical:<zone>:<place>` (a year). Places are rounded to about a km.
      className: 'WeatherCache',
      fields: {
        key: { type: 'String', required: true },
        kind: { type: 'String', required: true },
        data: { type: 'Object', required: true },
        fetchedAt: { type: 'Date', required: true },
        purgeAt: { type: 'Date', required: true },
      },
      classLevelPermissions: clp({}),
    },
  ],
  readable: ['HelpRequest', 'LocationShare'],
  live: ['HelpRequest', 'LocationShare'],
  unique: [
    { collection: 'RouteCache', keys: { key: 1 }, name: 'unique_key' },
    { collection: 'WeatherCache', keys: { key: 1 }, name: 'unique_key' },
    { collection: 'LocationShare', keys: { _p_trip: 1, _p_tripMember: 1 }, name: 'unique_member' },
  ],
  ttl: [
    { collection: 'HelpRequest', field: 'purgeAt', name: 'ttl_purgeAt' },
    { collection: 'LocationShare', field: 'purgeAt', name: 'ttl_purgeAt' },
    { collection: 'RouteCache', field: 'purgeAt', name: 'ttl_purgeAt' },
    { collection: 'WeatherCache', field: 'purgeAt', name: 'ttl_purgeAt' },
  ],
};
