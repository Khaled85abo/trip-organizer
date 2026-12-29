import { randomInt } from 'node:crypto';
import {
  BIG_SCREEN_CODE_MINUTES,
  bigScreenEnds,
  bigScreenIdInputSchema,
  bigScreenViewInputSchema,
  createBigScreenInputSchema,
  isStepArt,
  MAX_BIG_SCREENS,
  MAX_SCREEN_PHOTOS,
  moduleArtKindOf,
  openBigScreenInputSchema,
  roundPlace,
  updateBigScreenInputSchema,
  utcToZonedDate,
  type BigScreenMode,
  type BigScreenScene,
  type BigScreenStep,
  type BigScreenView,
  type GeoPoint,
  type StoredFile,
  type TranslatableText,
} from '@trip-organizer/shared';
import { urlExpiry } from '../../files/store';
import { newBudget } from '../budget';
import {
  assertWritable,
  audit,
  hashToken,
  keyedLock,
  master,
  newLinkToken,
  objectAccess,
  organizerAccess,
  organizersAcl,
  requireUser,
  type ParseObject,
  type ParseUser,
} from '../context';
import { weatherReader } from '../dayOf/weather';
import { forbidden, invalid, parseInput } from '../errors';
import { variantKey } from '../files/files';
import { platesOf } from '../scenes';
import type { CloudDeps, ParseSdk } from '../types';

const MINUTE = 60_000;
const withinBudget = newBudget();

/**
 * Big-screen links (docs/plans/shared-moments.md, section 5): a TV or a
 * projector shows the day or the trip's photos without signing in. It gets
 * what `BigScreenView` holds and nothing else: no names, needs, chat or
 * captions, and never a hidden photo. Links are kept as hashes. A TV is
 * connected with a number typed once within a quarter of an hour, because
 * nobody types a link with a remote.
 */
export function registerBigScreens(Parse: ParseSdk, deps: CloudDeps) {
  const lock = keyedLock();
  const placeWeather = weatherReader(Parse, deps);

  /** A new link and a new number. Whatever showed this screen until now goes dark. */
  const connect = async (screen: ParseObject) => {
    const { token, hash } = newLinkToken();
    const code = String(randomInt(0, 100_000_000)).padStart(8, '0');
    const codeExpiresAt = new Date(Date.now() + BIG_SCREEN_CODE_MINUTES * MINUTE);
    screen.set({ tokenHashes: [hash], codeHash: hashToken(code), codeExpiresAt });
    screen.unset('lastSeenAt');
    await screen.save(null, master);
    // Returned once: only their hashes are kept.
    return { screenId: screen.id!, token, code, codeExpiresAt: codeExpiresAt.toISOString() };
  };

  const ownScreen = async (screenId: string, user: ParseUser) => {
    const access = await objectAccess(Parse, 'BigScreen', screenId, user);
    if (!access.isOrganizer) throw forbidden('Only organizers manage the screens.');
    return access;
  };

  Parse.Cloud.define('createBigScreen', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(createBigScreenInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);
    assertWritable(trip);
    if (bigScreenEnds(trip.get('endDate') as Date) <= new Date()) throw invalid('LINK_INVALID');
    const release = await lock(input.tripId);
    try {
      const count = await new Parse.Query('BigScreen').equalTo('trip', trip).count(master);
      if (count >= MAX_BIG_SCREENS) throw invalid('TOO_MANY_SCREENS');
      const screen = new Parse.Object('BigScreen');
      screen.set({ trip, name: input.name, mode: input.mode });
      screen.setACL(organizersAcl(Parse, input.tripId));
      const connected = await connect(screen);
      await audit(Parse, {
        trip,
        actorType: 'user',
        actor: user.id,
        action: 'bigscreen.created',
        target: screen.id,
      });
      return connected;
    } finally {
      release();
    }
  });

  Parse.Cloud.define('connectBigScreen', async (request) => {
    const user = requireUser(Parse, request.user);
    const { screenId } = parseInput(bigScreenIdInputSchema, request.params);
    const { object: screen, trip } = await ownScreen(screenId, user);
    if (bigScreenEnds(trip.get('endDate') as Date) <= new Date()) throw invalid('LINK_INVALID');
    return connect(screen);
  });

  Parse.Cloud.define('updateBigScreen', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(updateBigScreenInputSchema, request.params);
    const { object: screen } = await ownScreen(input.screenId, user);
    if (input.name !== undefined) screen.set('name', input.name);
    if (input.mode !== undefined) screen.set('mode', input.mode);
    await screen.save(null, master);
    return { screenId: screen.id! };
  });

  Parse.Cloud.define('deleteBigScreen', async (request) => {
    const user = requireUser(Parse, request.user);
    const { screenId } = parseInput(bigScreenIdInputSchema, request.params);
    const { object: screen, trip } = await ownScreen(screenId, user);
    await screen.destroy(master);
    await audit(Parse, {
      trip,
      actorType: 'user',
      actor: user.id,
      action: 'bigscreen.ended',
      target: screenId,
    });
    return { deleted: true };
  });

  // --- The screen itself, without an account -------------------------------------------

  const tooMany = () =>
    new Parse.Error(Parse.Error.CONNECTION_FAILED, 'Too many requests. Try again soon.');

  /** The number typed on the TV becomes a link of its own, once. */
  Parse.Cloud.define('openBigScreen', async (request) => {
    const { code } = parseInput(openBigScreenInputSchema, request.params);
    // One in a hundred million a guess; everyone's guesses together stay few.
    if (!withinBudget(`ip:${request.ip ?? ''}`, 10) || !withinBudget('ip:all-codes', 200))
      throw tooMany();
    const screen = await new Parse.Query('BigScreen')
      .equalTo('codeHash', hashToken(code))
      .greaterThan('codeExpiresAt', new Date())
      .first(master);
    if (!screen) throw invalid('SCREEN_CODE_INVALID');
    const { token, hash } = newLinkToken();
    screen.addUnique('tokenHashes', hash);
    screen.unset('codeHash');
    screen.unset('codeExpiresAt');
    await screen.save(null, master);
    return { token };
  });

  const openScreen = async (token: string, ip: string | undefined) => {
    const tokenHash = hashToken(token);
    if (!withinBudget(`ip:view:${ip ?? ''}`, 300) || !withinBudget(tokenHash, 60)) throw tooMany();
    const screen = await new Parse.Query('BigScreen')
      .equalTo('tokenHashes', tokenHash)
      .include('trip')
      .first(master);
    const trip = screen?.get('trip') as ParseObject | undefined;
    if (
      !screen ||
      !trip?.get('endDate') ||
      bigScreenEnds(trip.get('endDate') as Date) <= new Date()
    )
      throw invalid('LINK_INVALID');
    return { screen, trip };
  };

  const signer = (prefix: string) => {
    const expiresAt = urlExpiry();
    return async (file: StoredFile | undefined) => {
      if (!file) return null;
      const { key } = variantKey(file, 'full');
      return key.startsWith(prefix) ? deps.files.signedUrl(key, { expiresAt }) : null;
    };
  };

  const stepOf = (a: ParseObject): BigScreenStep => {
    const art = a.get('art');
    const live = a.get('liveStatus') as { kind?: string; delayMinutes?: number } | undefined;
    return {
      id: a.id!,
      title: a.get('title') as TranslatableText,
      art: isStepArt(art) ? art : moduleArtKindOf(a.get('type'), a.get('config')),
      startAt: (a.get('startAt') as Date).toISOString(),
      endAt: (a.get('endAt') as Date | undefined)?.toISOString() ?? null,
      allDay: a.get('allDay') === true,
      place: (a.get('location') as { name?: string } | undefined)?.name ?? null,
      delayMinutes: live?.kind === 'delayed' ? (live.delayMinutes ?? null) : null,
    };
  };

  const stepsFrom = (trip: ParseObject, from: Date) =>
    new Parse.Query('Activity')
      .equalTo('trip', trip)
      .notEqualTo('status', 'cancelled')
      .greaterThan('startAt', from)
      .ascending('startAt')
      .limit(200)
      .find(master);

  /** Today's steps, and those of the next day that has any. */
  const daysOf = async (trip: ParseObject, now: Date): Promise<BigScreenView['days']> => {
    const timeZone = trip.get('timeZone') as string;
    const today = utcToZonedDate(now, timeZone);
    const byDay = new Map<string, BigScreenStep[]>([[today, []]]);
    for (const step of await stepsFrom(trip, new Date(now.getTime() - 26 * 60 * MINUTE))) {
      const date = utcToZonedDate(step.get('startAt') as Date, timeZone);
      if (date < today) continue;
      if (!byDay.has(date) && byDay.size === 2) break;
      byDay.set(date, [...(byDay.get(date) ?? []), stepOf(step)]);
    }
    return [...byDay].map(([date, steps]) => ({ date, steps }));
  };

  const photosOf = async (trip: ParseObject): Promise<BigScreenView['photos']> => {
    const rows = await new Parse.Query('Photo')
      .equalTo('trip', trip)
      .notEqualTo('hidden', true)
      .notEqualTo('mediaType', 'video')
      .descending('takenAt')
      .limit(MAX_SCREEN_PHOTOS)
      .find(master);
    const sign = signer(`trips/${trip.id}/`);
    const photos = await Promise.all(
      rows.map(async (p) => ({ id: p.id!, url: await sign(p.get('file') as StoredFile) })),
    );
    return photos.flatMap((p) => (p.url ? [{ id: p.id, url: p.url }] : []));
  };

  Parse.Cloud.define('bigScreenView', async (request): Promise<BigScreenView> => {
    const { token } = parseInput(bigScreenViewInputSchema, request.params);
    const { screen, trip } = await openScreen(token, request.ip);
    const now = new Date();
    // The organizers see that it is on; written once a minute, not at every look.
    const seen = screen.get('lastSeenAt') as Date | undefined;
    if (!seen || now.getTime() - seen.getTime() > MINUTE) {
      screen.set('lastSeenAt', now);
      await screen.save(null, master);
    }
    const mode = screen.get('mode') as BigScreenMode;
    return {
      mode,
      trip: {
        title: trip.get('title') as TranslatableText,
        emoji: (trip.get('emoji') as string | undefined) ?? null,
        themeId: (trip.get('theme') as { id?: string } | undefined)?.id ?? 'home',
        timeZone: trip.get('timeZone') as string,
        startDate: (trip.get('startDate') as Date).toISOString(),
        endDate: (trip.get('endDate') as Date).toISOString(),
      },
      now: now.toISOString(),
      days: mode === 'day' ? await daysOf(trip, now) : [],
      photos: mode === 'photos' ? await photosOf(trip) : [],
    };
  });

  /** The painted sky behind the day: the weather now, where the group is or is going next. */
  Parse.Cloud.define('bigScreenScene', async (request): Promise<BigScreenScene> => {
    const { token } = parseInput(bigScreenViewInputSchema, request.params);
    const { trip } = await openScreen(token, request.ip);
    const timeZone = trip.get('timeZone') as string;
    const now = new Date();
    const today = utcToZonedDate(now, timeZone);

    const near = (await stepsFrom(trip, new Date(now.getTime() - 12 * 60 * MINUTE))).filter((s) =>
      Boolean((s.get('location') as { geo?: GeoPoint } | undefined)?.geo),
    );
    const step =
      near.filter((s) => (s.get('startAt') as Date) <= now).at(-1) ??
      near.find((s) => utcToZonedDate(s.get('startAt') as Date, timeZone) === today);
    const geo =
      (step?.get('location') as { geo?: GeoPoint } | undefined)?.geo ??
      (trip.get('destination') as { geo?: GeoPoint } | undefined)?.geo;
    const weatherOn = Boolean(deps.config.WEATHER_URL || deps.config.WEATHER_ARCHIVE_URL);

    const sceneSet = trip.get('sceneSet') as ParseObject | undefined;
    const set = sceneSet
      ? await new Parse.Query('SceneSet').get(sceneSet.id!, master).catch(() => undefined)
      : undefined;
    const [signScene, signCover] = [signer('scenes/'), signer(`trips/${trip.id}/`)];
    const plates = await Promise.all(
      (set ? platesOf(set) : []).map(async (p) => ({ slot: p.slot, url: await signScene(p) })),
    );
    return {
      timeZone,
      today,
      weather:
        geo && weatherOn ? await placeWeather(roundPlace(geo), timeZone, [today], today) : null,
      plates: plates.flatMap((p) => (p.url ? [{ slot: p.slot, url: p.url }] : [])),
      coverUrl: await signCover(trip.get('coverImage') as StoredFile | undefined),
    };
  });
}
