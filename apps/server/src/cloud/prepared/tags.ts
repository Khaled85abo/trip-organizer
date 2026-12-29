import { randomBytes } from 'node:crypto';
import {
  foundTagInputSchema,
  isWorn,
  makeTagsInputSchema,
  saveTagPhoneInputSchema,
  tagIdInputSchema,
  tagsEnd,
  tripTagsInputSchema,
  type FoundTag,
  type TagKind,
  type TripTag,
  type TripTags,
} from '@trip-organizer/shared';
import { newBudget } from '../budget';
import {
  assertWritable,
  audit,
  findAll,
  keyedLock,
  master,
  objectAccess,
  organizerAccess,
  requireUser,
  type ParseObject,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import type { ParseSdk } from '../types';

const withinBudget = newBudget();

/**
 * Badges, wristbands and luggage tags (docs/plans/well-prepared.md, section 6).
 * A tag carries a random code and nothing else. Whoever scans it sees a number
 * to call: no name, no trip, no place. One of each kind for a member; a lost
 * one is ended, and the next print gets a new code.
 */
export function registerTags(Parse: ParseSdk) {
  const lock = keyedLock();
  const row = (tag: ParseObject): TripTag => ({
    id: tag.id!,
    memberId: (tag.get('tripMember') as ParseObject).id!,
    kind: tag.get('kind') as TagKind,
    token: tag.get('token') as string,
  });

  Parse.Cloud.define('tripTags', async (request): Promise<TripTags> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(tripTagsInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const tags = await findAll(new Parse.Query('TripTag').equalTo('trip', trip));
    return { phone: (trip.get('tagPhone') as string | undefined) ?? null, tags: tags.map(row) };
  });

  Parse.Cloud.define('saveTagPhone', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId, phone } = parseInput(saveTagPhoneInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    assertWritable(trip);
    trip.set('tagPhone', phone);
    await trip.save(null, master);
    return { phone };
  });

  /** The codes for these members, new where there is none yet. */
  Parse.Cloud.define('makeTags', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId, kind, memberIds } = parseInput(makeTagsInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    assertWritable(trip);
    if (tagsEnd(trip.get('endDate') as Date) <= new Date()) throw invalid('LINK_INVALID');
    if (!trip.get('tagPhone')) throw invalid('TAG_PHONE_NEEDED');
    const release = await lock(tripId);
    try {
      const wanted = [...new Set(memberIds)];
      const [members, existing] = await Promise.all([
        findAll(
          new Parse.Query('TripMember').equalTo('trip', trip).containedIn('objectId', wanted),
        ),
        findAll(new Parse.Query('TripTag').equalTo('trip', trip).equalTo('kind', kind)),
      ]);
      const has = new Set(existing.map((t) => (t.get('tripMember') as ParseObject).id));
      const fresh = members
        .filter((m) => !has.has(m.id))
        .map((member) => {
          const tag = new Parse.Object('TripTag');
          const token = randomBytes(16).toString('base64url');
          tag.set({ trip, tripMember: member, kind, token, createdBy: user });
          return tag;
        });
      if (fresh.length) {
        await Parse.Object.saveAll(fresh, master);
        await audit(Parse, {
          trip,
          actorType: 'user',
          actor: user.id,
          action: 'tags.made',
          target: `${fresh.length} ${kind}`,
        });
      }
      const ids = new Set(members.map((m) => m.id));
      return {
        tags: [...existing, ...fresh]
          .filter((t) => ids.has((t.get('tripMember') as ParseObject).id))
          .map(row),
      };
    } finally {
      release();
    }
  });

  /** A lost one: its code stops working at once. */
  Parse.Cloud.define('endTag', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tagId } = parseInput(tagIdInputSchema, request.params);
    const { object: tag, trip, isOrganizer } = await objectAccess(Parse, 'TripTag', tagId, user);
    if (!isOrganizer) throw forbidden('Only organizers can end a tag.');
    await tag.destroy(master);
    await audit(Parse, {
      trip,
      actorType: 'user',
      actor: user.id,
      action: 'tag.ended',
      target: tagId,
    });
    return { ended: true };
  });

  // --- Whoever found it, without an account ----------------------------------------------

  Parse.Cloud.define('foundTag', async (request): Promise<FoundTag> => {
    const { token } = parseInput(foundTagInputSchema, request.params);
    if (!withinBudget(`ip:${request.ip ?? ''}`, 60) || !withinBudget(token, 60))
      throw new Parse.Error(
        Parse.Error.CONNECTION_FAILED,
        'Too many requests. Try again in a minute.',
      );
    const tag = await new Parse.Query('TripTag')
      .equalTo('token', token)
      .include('trip')
      .first(master);
    const trip = tag?.get('trip') as ParseObject | undefined;
    const phone = trip?.get('tagPhone') as string | undefined;
    const last = trip?.get('endDate') as Date | undefined;
    if (!tag || !phone || !last || tagsEnd(last) <= new Date()) throw invalid('LINK_INVALID');
    return { worn: isWorn(tag.get('kind') as TagKind), phone };
  });
}
