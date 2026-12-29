import {
  claimPackingItemInputSchema,
  MAX_PACKING_ITEMS,
  packingItemIdInputSchema,
  savePackingItemInputSchema,
} from '@trip-organizer/shared';
import {
  assertWritable,
  firstNameOf,
  keyedLock,
  master,
  objectAccess,
  organizerAccess,
  requireUser,
  tripAcl,
  type ParseObject,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Shared packing items (docs/plans/day-companions.md, section 5): organizers
 * list what the group needs once; each item is claimed by one member, who can
 * give it back. Everyone on the trip reads the list, live.
 */
export function registerPacking(Parse: ParseSdk, _deps: CloudDeps) {
  // One claim at a time per item, re-read inside the lock (security-review-2.md, S42).
  const lock = keyedLock();
  Parse.Cloud.define('savePackingItem', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(savePackingItemInputSchema, request.params);
    const access = await organizerAccess(Parse, input.tripId, user);
    assertWritable(access.trip);
    let item: ParseObject;
    if (input.itemId) {
      item = await new Parse.Query('PackingItem').get(input.itemId, master).catch(() => {
        throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Item not found.');
      });
      if ((item.get('trip') as ParseObject).id !== access.trip.id)
        throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Item not found.');
    } else {
      const count = await new Parse.Query('PackingItem').equalTo('trip', access.trip).count(master);
      if (count >= MAX_PACKING_ITEMS) throw invalid('TOO_MANY_ITEMS');
      item = new Parse.Object('PackingItem');
      item.set({ trip: access.trip, createdBy: access.member });
      item.setACL(tripAcl(Parse, access.trip.id!));
    }
    item.set('title', input.title);
    await item.save(null, master);
    return { itemId: item.id };
  });

  Parse.Cloud.define('deletePackingItem', async (request) => {
    const user = requireUser(Parse, request.user);
    const { itemId } = parseInput(packingItemIdInputSchema, request.params);
    const { object, isOrganizer, trip } = await objectAccess(Parse, 'PackingItem', itemId, user);
    if (!isOrganizer) throw forbidden('Only organizers can remove shared items.');
    assertWritable(trip);
    await object.destroy(master);
    return { deleted: true };
  });

  Parse.Cloud.define('claimPackingItem', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(claimPackingItemInputSchema, request.params);
    const { member, isOrganizer, trip } = await objectAccess(
      Parse,
      'PackingItem',
      input.itemId,
      user,
    );
    assertWritable(trip);
    const release = await lock(`packing:${input.itemId}`);
    try {
      const object = await new Parse.Query('PackingItem').get(input.itemId, master);
      const holder = object.get('claimedBy') as ParseObject | undefined;
      if (input.claim) {
        if (holder && holder.id !== member.id) throw invalid('ALREADY_CLAIMED');
        object.set({ claimedBy: member, claimedName: firstNameOf(member) });
      } else {
        // The claimer gives it back; an organizer may free it for someone else.
        if (holder && holder.id !== member.id && !isOrganizer)
          throw forbidden('Only the member who brings it can give it back.');
        object.unset('claimedBy');
        object.unset('claimedName');
      }
      await object.save(null, master);
      return { claimed: input.claim };
    } finally {
      release();
    }
  });
}
