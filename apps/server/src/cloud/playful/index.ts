import {
  isWishKind,
  saveWishInputSchema,
  tripWishesInputSchema,
  type TripWishes,
} from '@trip-organizer/shared';
import {
  assertWritable,
  findAll,
  keyedLock,
  master,
  requireUser,
  tripAccess,
  type ParseObject,
} from '../context';
import { parseInput } from '../errors';
import type { ParseSdk } from '../types';

const kindsOf = (row: ParseObject | null | undefined) =>
  ((row?.get('kinds') as unknown[] | undefined) ?? []).filter(isWishKind);

/**
 * Wish cards (docs/plans/playful-planning.md, section 5): before the trip,
 * members put hearts on activities they would enjoy. Everyone gets how many
 * hearts each has, and their own; nobody, an organizer included, gets whose.
 */
export function registerPlayful(Parse: ParseSdk) {
  const lock = keyedLock();

  Parse.Cloud.define('saveWish', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId, kind, on } = parseInput(saveWishInputSchema, request.params);
    const { trip, member } = await tripAccess(Parse, tripId, user);
    assertWritable(trip);
    // One row per member: two quick swipes must not make two of them.
    const release = await lock(member.id!);
    try {
      let row = await new Parse.Query('Wish').equalTo('tripMember', member).first(master);
      if (!row) {
        if (!on) return { mine: [] };
        row = new Parse.Object('Wish');
        row.set({ trip, tripMember: member, kinds: [kind] });
        // Nobody at all: read through `tripWishes` alone.
        row.setACL(new Parse.ACL());
      } else if (on) row.addUnique('kinds', kind);
      else row.remove('kinds', kind);
      await row.save(null, master);
      return { mine: kindsOf(row) };
    } finally {
      release();
    }
  });

  Parse.Cloud.define('tripWishes', async (request): Promise<TripWishes> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(tripWishesInputSchema, request.params);
    const { trip, member } = await tripAccess(Parse, tripId, user);
    const rows = await findAll(new Parse.Query('Wish').equalTo('trip', trip));
    const hearts: Record<string, number> = {};
    for (const row of rows) for (const kind of kindsOf(row)) hearts[kind] = (hearts[kind] ?? 0) + 1;
    return {
      hearts,
      mine: kindsOf(rows.find((r) => (r.get('tripMember') as ParseObject).id === member.id)),
      people: rows.filter((r) => kindsOf(r).length).length,
    };
  });
}
