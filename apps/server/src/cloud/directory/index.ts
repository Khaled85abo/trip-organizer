import { saveMyCardInputSchema, type StoredFile } from '@trip-organizer/shared';
import { claimUpload, deleteStoredFiles } from '../files/files';
import { master, requireUser, tripAccess, type ParseUser } from '../context';
import { parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Who's who (docs/04-features.md#whos-who-p3): each member's card on a trip,
 * with a photo, a short "about me" and fun-fact answers. Phone and email
 * appear on the card only while the member chooses to share them, and are
 * copied from their profile so they stay current.
 */
async function contactOf(Parse: ParseSdk, user: ParseUser) {
  const profile = await new Parse.Query('TravelProfile').equalTo('owner', user).first(master);
  const fresh = await Parse.User.createWithoutData(user.id!).fetch(master);
  const email = fresh.get('email') as string | undefined;
  const phone = profile?.get('phone') as string | undefined;
  return { ...(email ? { email } : {}), ...(phone ? { phone } : {}) };
}

/** Keeps shared contact details in step with the profile (called after it is saved). */
export async function refreshSharedContacts(Parse: ParseSdk, user: ParseUser) {
  const rows = await new Parse.Query('TripMember')
    .equalTo('user', user)
    .exists('contact')
    .limit(1000)
    .find(master);
  if (!rows.length) return;
  const contact = await contactOf(Parse, user);
  for (const row of rows) row.set('contact', contact);
  await Parse.Object.saveAll(rows, master);
}

export function registerDirectory(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('saveMyCard', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveMyCardInputSchema, request.params);
    const { member } = await tripAccess(Parse, input.tripId, user);

    if (input.about !== undefined) {
      if (input.about) member.set('about', input.about);
      else member.unset('about');
    }
    if (input.funFacts) {
      const answers = Object.fromEntries(Object.entries(input.funFacts).filter(([, v]) => v));
      member.set('funFacts', answers);
    }
    if (input.interests) {
      if (input.interests.length) member.set('interests', input.interests);
      else member.unset('interests');
    }
    if (input.shareContact !== undefined) {
      if (input.shareContact) member.set('contact', await contactOf(Parse, user));
      else member.unset('contact');
      const row = await new Parse.Query('TripMemberPrivate')
        .equalTo('tripMember', member)
        .first(master);
      if (row) {
        row.set('contactShared', input.shareContact);
        await row.save(null, master);
      }
    }
    const previous = member.get('avatarImage') as StoredFile | undefined;
    if (input.photoUploadId) {
      member.set(
        'avatarImage',
        await claimUpload(Parse, {
          uploadId: input.photoUploadId,
          user,
          tripId: input.tripId,
          purposes: ['avatar'],
          claimedBy: { className: 'TripMember', objectId: member.id },
        }),
      );
    } else if (input.photoUploadId === null) {
      member.unset('avatarImage');
    }
    await member.save(null, master);
    if (input.photoUploadId !== undefined && previous) await deleteStoredFiles(deps, [previous]);
    return { memberId: member.id };
  });
}
