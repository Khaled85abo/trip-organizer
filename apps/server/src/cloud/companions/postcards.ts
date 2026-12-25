import {
  createPostcardInputSchema,
  defaultTripSettings,
  isStepArt,
  keepPostcardInputSchema,
  MAX_POSTCARD_EMAILS_PER_DAY,
  MAX_POSTCARDS_PER_DAY,
  moduleArtKindOf,
  pickText,
  POSTCARD_DAYS,
  postcardByTokenInputSchema,
  postcardIdInputSchema,
  utcToZonedDate,
  type PostcardView,
  type StoredFile,
  type TranslatableText,
  type TripSettings,
} from '@trip-organizer/shared';
import { emailLocale, renderEmail } from '../../email/templates';
import {
  audit,
  firstNameOf,
  hashToken,
  master,
  newLinkToken,
  requireUser,
  tripAccess,
  userOnlyAcl,
  type ParseObject,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { variantKey } from '../files/files';
import { activityOfTrip } from '../media/photos';
import { urlExpiry } from '../../files/store';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Painted postcards (docs/plans/day-companions.md, section 9): from a step, a
 * member sends the city's painted plate in the step's weather, a message,
 * the step's illustration as the stamp and, if they like, one of their own
 * photos from the trip's wall. The recipient opens it by link (or email) and
 * sees that card and nothing else. The link lasts 30 days unless kept; the
 * token is stored only as a hash; the recipient's address is never stored.
 */
const DAY = 86_400_000;
const POSTCARD_PAGE = (base: string, locale: string, token: string) =>
  `${base}/${locale}/postcard/${token}`;

/** Guesses per token and minute: the link opens a card, never more. */
const budget = new Map<string, { count: number; resetAt: number }>();
function withinBudget(key: string, limit = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = budget.get(key);
  if (!entry || entry.resetAt < now) {
    if (budget.size > 5_000) {
      for (const [k, e] of budget) if (e.resetAt < now) budget.delete(k);
      for (const k of budget.keys()) {
        if (budget.size <= 5_000) break;
        if (!k.startsWith('ip:')) budget.delete(k);
      }
    }
    budget.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

export function registerPostcards(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('createPostcard', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(createPostcardInputSchema, request.params);
    const access = await tripAccess(Parse, input.tripId, user);
    const trip = access.trip;
    const settings = { ...defaultTripSettings, ...(trip.get('settings') ?? {}) } as TripSettings;
    if (!settings.postcards) throw invalid('POSTCARDS_OFF');
    // Counted in the audit log: deleting a postcard must not hand back another email.
    const sentToday = (action: string) =>
      new Parse.Query('AuditLog')
        .equalTo('actorType', 'user')
        .equalTo('actor', user.id)
        .equalTo('action', action)
        .greaterThan('at', new Date(Date.now() - DAY))
        .count(master);
    if ((await sentToday('postcard.created')) >= MAX_POSTCARDS_PER_DAY)
      throw invalid('TOO_MANY_POSTCARDS');
    if (input.email && (await sentToday('postcard.emailed')) >= MAX_POSTCARD_EMAILS_PER_DAY)
      throw invalid('TOO_MANY_POSTCARDS');
    const step = (await activityOfTrip(Parse, input.tripId, input.activityId))!;

    let photo: ParseObject | undefined;
    if (input.photoId) {
      photo = await new Parse.Query('Photo').get(input.photoId, master).catch(() => undefined);
      const own =
        photo &&
        (photo.get('trip') as ParseObject).id === trip.id &&
        (photo.get('uploader') as ParseObject).id === access.member.id &&
        (photo.get('mediaType') ?? 'photo') === 'photo' &&
        !photo.get('hidden');
      if (!own) throw forbidden('Only your own photos from this trip can go on a postcard.');
    }

    const sceneSet = trip.get('sceneSet') as ParseObject | undefined;
    let plate: string | undefined;
    if (input.plate && sceneSet) {
      const set = await new Parse.Query('SceneSet')
        .get(sceneSet.id!, master)
        .catch(() => undefined);
      if ((set?.get('plates') as StoredFile[] | undefined)?.some((p) => p.slot === input.plate))
        plate = input.plate;
    }

    const now = new Date();
    const timeZone = trip.get('timeZone') as string;
    const title = trip.get('title') as TranslatableText;
    const placeName = (step.get('location') as { name?: string } | undefined)?.name;
    const city =
      (trip.get('destination') as { name?: string } | undefined)?.name ??
      placeName ??
      pickText(title, 'en');
    const stored = step.get('art');
    const { token, hash } = newLinkToken();
    const expiresAt = new Date(now.getTime() + POSTCARD_DAYS * DAY);
    const card = new Parse.Object('Postcard');
    card.set({
      user,
      trip,
      activity: step,
      senderName: firstNameOf(access.member),
      message: input.message,
      art: isStepArt(stored) ? stored : moduleArtKindOf(step.get('type'), step.get('config')),
      city,
      date: utcToZonedDate(now, timeZone),
      themeId: (trip.get('theme') as { id?: string } | undefined)?.id ?? 'home',
      tokenHash: hash,
      expiresAt,
      kept: false,
      purgeAt: new Date(expiresAt.getTime() + DAY),
    });
    if (placeName) card.set('place', placeName);
    if (plate && sceneSet) card.set({ plate, sceneSet });
    if (photo) card.set('photo', photo);
    card.setACL(userOnlyAcl(Parse, user));
    await card.save(null, master);
    await audit(Parse, {
      trip,
      actorType: 'user',
      actor: user.id,
      action: 'postcard.created',
      target: card.id,
    });

    const locale = input.locale ?? emailLocale(user.get('locale'));
    const url = POSTCARD_PAGE(deps.config.WEB_URL, locale, token);
    let emailed = false;
    if (input.email) {
      await deps.mailer
        .send(
          renderEmail({
            kind: 'postcard',
            to: input.email,
            locale,
            themeId: card.get('themeId') as string,
            link: url,
            params: { name: card.get('senderName') as string, city, message: input.message },
          }),
        )
        .then(() => (emailed = true))
        .catch(() => undefined);
      await audit(Parse, {
        trip,
        actorType: 'user',
        actor: user.id,
        action: 'postcard.emailed',
        target: card.id,
      });
    }
    // The plain token is returned once and never stored.
    return { postcardId: card.id, token, url, emailed, expiresAt: expiresAt.toISOString() };
  });

  /** The recipient's view, without an account: the card and nothing else. */
  Parse.Cloud.define('postcardByToken', async (request) => {
    const { token } = parseInput(postcardByTokenInputSchema, request.params);
    const tokenHash = hashToken(token);
    if (!withinBudget(`ip:${request.ip ?? ''}`, 120) || !withinBudget(tokenHash))
      throw new Parse.Error(Parse.Error.CONNECTION_FAILED, 'Too many requests. Try again soon.');
    const card = await new Parse.Query('Postcard').equalTo('tokenHash', tokenHash).first(master);
    if (!card || (!card.get('kept') && (card.get('expiresAt') as Date) < new Date()))
      throw invalid('LINK_INVALID');

    const expiresAt = urlExpiry();
    const sign = async (file: StoredFile | undefined, prefix: string) => {
      if (!file) return null;
      const { key } = variantKey(file, 'full');
      return key.startsWith(prefix) ? deps.files.signedUrl(key, { expiresAt }) : null;
    };
    let plateUrl: string | null = null;
    const sceneSet = card.get('sceneSet') as ParseObject | undefined;
    if (sceneSet && card.get('plate')) {
      const set = await new Parse.Query('SceneSet')
        .get(sceneSet.id!, master)
        .catch(() => undefined);
      const file = (set?.get('plates') as StoredFile[] | undefined)?.find(
        (p) => p.slot === card.get('plate'),
      );
      plateUrl = await sign(file, 'scenes/');
    }
    let photoUrl: string | null = null;
    const photoRef = card.get('photo') as ParseObject | undefined;
    if (photoRef) {
      const photo = await new Parse.Query('Photo').get(photoRef.id!, master).catch(() => undefined);
      // A photo hidden by an organizer since leaves the card.
      if (photo && !photo.get('hidden'))
        photoUrl = await sign(
          photo.get('file') as StoredFile,
          `trips/${(card.get('trip') as ParseObject).id}/`,
        );
    }
    const view: PostcardView = {
      senderName: card.get('senderName'),
      message: card.get('message'),
      art: card.get('art'),
      city: card.get('city'),
      place: card.get('place') ?? null,
      date: card.get('date'),
      themeId: card.get('themeId'),
      plateUrl,
      photoUrl,
      expiresAt: card.get('kept') ? null : (card.get('expiresAt') as Date).toISOString(),
    };
    return view;
  });

  const ownCard = async (postcardId: string, userId: string) => {
    const card = await new Parse.Query('Postcard').get(postcardId, master).catch(() => undefined);
    if (!card || (card.get('user') as ParseObject).id !== userId)
      throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Postcard not found.');
    return card;
  };

  Parse.Cloud.define('keepPostcard', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(keepPostcardInputSchema, request.params);
    const card = await ownCard(input.postcardId, user.id!);
    card.set('kept', input.keep);
    if (input.keep) card.unset('purgeAt');
    else card.set('purgeAt', new Date((card.get('expiresAt') as Date).getTime() + DAY));
    await card.save(null, master);
    return { kept: input.keep };
  });

  Parse.Cloud.define('deletePostcard', async (request) => {
    const user = requireUser(Parse, request.user);
    const { postcardId } = parseInput(postcardIdInputSchema, request.params);
    const card = await ownCard(postcardId, user.id!);
    await card.destroy(master);
    return { deleted: true };
  });
}
