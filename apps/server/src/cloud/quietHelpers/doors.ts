import {
  daysLeftUntil,
  saveTripDoorInputSchema,
  tripDoorsInputSchema,
  type DoorKind,
  type TripDoorView,
} from '@trip-organizer/shared';
import {
  assertWritable,
  keyedLock,
  master,
  organizerAccess,
  requireUser,
  tripAccess,
  type ParseObject,
} from '../context';
import { forbidden, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * The trip's advent calendar (docs/plans/quiet-helpers.md, section 7). The
 * class is closed to clients: `tripDoors` sends a member only the doors whose
 * day has come on the trip's own clock, so nobody can peek. Organizers may
 * ask for all of them, to fill them.
 */
export function registerDoors(Parse: ParseSdk, _deps: CloudDeps) {
  const lock = keyedLock();

  Parse.Cloud.define(
    'tripDoors',
    async (request): Promise<{ daysLeft: number; doors: TripDoorView[] }> => {
      const user = requireUser(Parse, request.user);
      const { tripId, edit } = parseInput(tripDoorsInputSchema, request.params);
      const { trip, isOrganizer } = await tripAccess(Parse, tripId, user);
      if (edit && !isOrganizer) throw forbidden('Only organizers can see every door.');
      const daysLeft = daysLeftUntil(
        trip.get('startDate') as Date,
        trip.get('timeZone') as string,
        new Date(),
      );
      const count = ((trip.get('settings') ?? {}) as { doors?: number }).doors ?? 0;
      if (!edit && (!count || daysLeft < 0 || daysLeft > count)) return { daysLeft, doors: [] };
      const query = new Parse.Query('TripDoor').equalTo('trip', trip).include('tripMember');
      if (!edit) {
        query.greaterThanOrEqualTo('daysLeft', daysLeft);
        query.lessThanOrEqualTo('daysLeft', count);
      }
      const rows = await query.descending('daysLeft').limit(20).find(master);
      return {
        daysLeft,
        doors: rows.map((row) => {
          const member = row.get('tripMember') as ParseObject | undefined;
          return {
            daysLeft: row.get('daysLeft') as number,
            kind: row.get('kind') as DoorKind,
            text: (row.get('text') as string | undefined) ?? null,
            member: member?.id
              ? { id: member.id, name: (member.get('displayName') as string | undefined) ?? '' }
              : null,
          };
        }),
      };
    },
  );

  Parse.Cloud.define('saveTripDoor', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId, daysLeft, content } = parseInput(saveTripDoorInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    assertWritable(trip);
    let member: ParseObject | null = null;
    if (content?.kind === 'member') {
      member = await new Parse.Query('TripMember').get(content.memberId, master).catch(() => null);
      if (!member || (member.get('trip') as ParseObject).id !== trip.id)
        throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Member not found.');
    }
    const release = await lock(`${trip.id}:${daysLeft}`);
    try {
      const existing = await new Parse.Query('TripDoor')
        .equalTo('trip', trip)
        .equalTo('daysLeft', daysLeft)
        .first(master);
      if (!content) {
        await existing?.destroy(master);
        return { saved: true };
      }
      const row = existing ?? new Parse.Object('TripDoor');
      row.set({ trip, daysLeft, kind: content.kind });
      if (content.text) row.set('text', content.text);
      else row.unset('text');
      if (member) row.set('tripMember', member);
      else row.unset('tripMember');
      // Nobody's to read directly, organizers included.
      row.setACL(new Parse.ACL());
      await row.save(null, master);
      return { saved: true };
    } finally {
      release();
    }
  });
}
