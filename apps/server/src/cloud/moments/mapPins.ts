import {
  addMapPinInputSchema,
  defaultTripSettings,
  mapPinIdInputSchema,
  MAX_PINS_PER_MEMBER,
  MAX_PINS_PER_TRIP,
  type TripSettings,
} from '@trip-organizer/shared';
import {
  assertWritable,
  master,
  objectAccess,
  requireUser,
  tripAccess,
  tripAcl,
  type ParseObject,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { createPhoto } from '../media/photos';
import type { ParseSdk } from '../types';

/**
 * Our map (docs/plans/shared-moments.md, section 3): places members put on
 * the trip's map for each other. The position is one they chose, never where
 * their phone is unless they put it there. A photo is an ordinary one of the
 * wall, so hiding or removing it there works here too (D4).
 */
export function registerMapPins(Parse: ParseSdk) {
  Parse.Cloud.define('addMapPin', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(addMapPinInputSchema, request.params);
    const access = await tripAccess(Parse, input.tripId, user);
    assertWritable(access.trip);
    const settings = {
      ...defaultTripSettings,
      ...(access.trip.get('settings') ?? {}),
    } as TripSettings;
    if (!settings.ourMap) throw invalid('OUR_MAP_OFF');
    const pins = () => new Parse.Query('MapPin').equalTo('trip', access.trip);
    const [all, mine] = await Promise.all([
      pins().count(master),
      pins().equalTo('tripMember', access.member).count(master),
    ]);
    if (all >= MAX_PINS_PER_TRIP || mine >= MAX_PINS_PER_MEMBER) throw invalid('TOO_MANY_PINS');

    const photo = input.uploadId
      ? await createPhoto(Parse, {
          access,
          user,
          uploadId: input.uploadId,
          caption: input.text,
          purposes: ['photo'],
        })
      : undefined;
    const pin = new Parse.Object('MapPin');
    pin.set({
      trip: access.trip,
      tripMember: access.member,
      geo: input.geo,
      text: input.text,
      ...(photo ? { photo } : {}),
    });
    pin.setACL(tripAcl(Parse, input.tripId));
    await pin.save(null, master);
    return { pinId: pin.id, photoId: photo?.id ?? null };
  });

  Parse.Cloud.define('deleteMapPin', async (request) => {
    const user = requireUser(Parse, request.user);
    const { pinId } = parseInput(mapPinIdInputSchema, request.params);
    const {
      object: pin,
      member,
      isOrganizer,
      trip,
    } = await objectAccess(Parse, 'MapPin', pinId, user);
    if (!isOrganizer && (pin.get('tripMember') as ParseObject).id !== member.id)
      throw forbidden('Only the person who added a place or an organizer can remove it.');
    assertWritable(trip);
    // The photo stays on the wall, where its uploader and the organizers can remove it.
    await pin.destroy(master);
    return { deleted: true };
  });
}
