import {
  addVenuesInputSchema,
  answerVenueInputSchema,
  askVenuesInputSchema,
  MAX_OPEN_VENUE_REQUESTS,
  MAX_VENUES,
  mealConfigSchema,
  menuSuits,
  pickText,
  VENUE_LINK_DAYS,
  venueAskIdInputSchema,
  venueLinkInputSchema,
  venueRequestIdInputSchema,
  venueRequestsInputSchema,
  venueViewInputSchema,
  type PartnerType,
  type ProfileSnapshot,
  type TranslatableText,
  type TripConsent,
  type Venue,
  type VenueAnswer,
  type VenueAskRow,
  type VenueMoney,
  type VenueNeeds,
  type VenueRequestRow,
  type VenueView,
} from '@trip-organizer/shared';
import { emailLocale, formatDateTime, renderEmail, type EmailKind } from '../../email/templates';
import { invalidateStaleChoices, syncModuleActions } from '../activities/activities';
import { newBudget } from '../budget';
import { recordChange } from '../changes';
import {
  assertWritable,
  audit,
  findAll,
  hashIp,
  hashToken,
  keyedLock,
  mapLimit,
  master,
  newLinkToken,
  objectAccess,
  organizerAccess,
  organizerUsers,
  requireUser,
  stepAudience,
  travellingMembers,
  type ParseObject,
  type ParseUser,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { notify } from '../notify';
import type { CloudDeps, ParseSdk } from '../types';

const DAY = 24 * 3_600_000;
/** Emails to venues an organizer may send in a day: plenty for five requests, useless for spam. */
const DAILY_EMAILS = 80;

type RequestState = VenueRequestRow['state'];

const eats = (s: Partial<ProfileSnapshot>) =>
  Boolean((s.dietType && s.dietType !== 'none') || s.allergies?.length || s.intolerances?.length);

/** The needs as numbers: no names, no notes, nothing that says who. */
export function countNeeds(
  members: { consent?: TripConsent | undefined; snapshot?: ProfileSnapshot | undefined }[],
): VenueNeeds {
  const diets = new Map<VenueNeeds['diets'][number]['diet'], number>();
  const allergies = new Map<string, VenueNeeds['allergies'][number]>();
  const intolerances = new Map<string, VenueNeeds['intolerances'][number]>();
  const access = new Map<string, VenueNeeds['access'][number]>();
  let alcoholFree = 0;
  let notShared = 0;
  for (const { consent, snapshot } of members) {
    if (!consent?.partners || consent.withdrawnAt) {
      notShared += 1;
      continue;
    }
    if (!snapshot) continue;
    if (snapshot.dietType && snapshot.dietType !== 'none')
      diets.set(snapshot.dietType, (diets.get(snapshot.dietType) ?? 0) + 1);
    for (const { code, severity } of snapshot.allergies ?? []) {
      const key = `${code}:${severity}`;
      const row = allergies.get(key) ?? { code, severe: severity === 'severe', count: 0 };
      allergies.set(key, { ...row, count: row.count + 1 });
    }
    for (const { code } of snapshot.intolerances ?? []) {
      // One written in the member's own words is theirs: it could name them.
      if (!code) continue;
      const row = intolerances.get(code) ?? { code, count: 0 };
      intolerances.set(code, { ...row, count: row.count + 1 });
    }
    if (snapshot.alcohol === 'no') alcoholFree += 1;
    for (const need of ['wheelchair', 'reducedMobility', 'hearing', 'vision'] as const)
      if (snapshot.accessibility?.[need])
        access.set(need, { need, count: (access.get(need)?.count ?? 0) + 1 });
  }
  const most = <T extends { count: number }>(rows: Iterable<T>) =>
    [...rows].sort((a, b) => b.count - a.count);
  return {
    diets: most([...diets].map(([diet, count]) => ({ diet, count }))),
    allergies: most(allergies.values()).sort((a, b) => Number(b.severe) - Number(a.severe)),
    intolerances: most(intolerances.values()),
    alcoholFree,
    access: most(access.values()),
    notShared,
  };
}

/**
 * Asking several venues (docs/plans/well-prepared.md, section 4). An organizer
 * writes one request; each venue gets a link of its own, kept as a hash, and
 * answers on a page without an account. Clients never read the two classes:
 * organizers go through `venueRequests`, venues through `venueView`. Needs are
 * counted when a page is opened and never stored with the request.
 */
export function registerVenues(Parse: ParseSdk, deps: CloudDeps) {
  const lock = keyedLock();
  /** One change at a time per request: two organizers cannot choose two venues. */
  const alone = async <T>(key: string, fn: () => Promise<T>): Promise<T> => {
    const release = await lock(key);
    try {
      return await fn();
    } finally {
      release();
    }
  };
  const withinBudget = newBudget();
  const salt = deps.config.PARSE_MASTER_KEY;

  const asksOf = (request: ParseObject) =>
    new Parse.Query('VenueAsk').equalTo('request', request).ascending('order').find(master);

  const closesAt = (request: ParseObject) =>
    new Date((request.get('startAt') as Date).getTime() + VENUE_LINK_DAYS * DAY);

  /** Everyone at the table with what they agreed to share, by member. */
  async function tableOf(request: ParseObject, trip: ParseObject) {
    const activity = request.get('activity') as ParseObject | undefined;
    const step = activity
      ? await new Parse.Query('Activity').get(activity.id!, master).catch(() => null)
      : null;
    const members = step
      ? await stepAudience(Parse, trip, step, 'attending')
      : await travellingMembers(Parse, trip);
    const rows = await new Parse.Query('TripMemberPrivate')
      .containedIn('tripMember', members)
      .limit(10_000)
      .find(master);
    const rowOf = new Map(rows.map((r) => [(r.get('tripMember') as ParseObject).id!, r]));
    return members.map((m) => ({
      consent: rowOf.get(m.id!)?.get('consent') as TripConsent | undefined,
      snapshot: rowOf.get(m.id!)?.get('profileSnapshot') as ProfileSnapshot | undefined,
    }));
  }

  async function sendMail(
    kind: Extract<EmailKind, 'venueAsk' | 'venueChosen' | 'venueClosed'>,
    ask: ParseObject,
    request: ParseObject,
    trip: ParseObject,
    link?: string,
  ): Promise<boolean> {
    const locale = emailLocale(ask.get('locale'));
    const timeZone = trip.get('timeZone') as string;
    const contact = request.get('contact') as { name?: string };
    return deps.mailer
      .send(
        renderEmail({
          kind,
          to: ask.get('email') as string,
          locale,
          themeId: (trip.get('theme') as { id: string }).id,
          ...(link ? { link } : {}),
          params: {
            trip: request.get('title') as string,
            what: request.get('title') as string,
            venue: ask.get('name') as string,
            organizer: contact.name ?? '',
            people: String(request.get('people')),
            date: formatDateTime(request.get('startAt') as Date, locale, timeZone),
            expires: formatDateTime(closesAt(request), locale, timeZone),
          },
        }),
      )
      .then(() => true)
      .catch((err: Error) => {
        deps.logger.warn({ err: err.message, askId: ask.id }, 'Email to a venue failed');
        return false;
      });
  }

  /** A fresh link for one venue; any earlier one stops working. */
  async function connect(
    ask: ParseObject,
    request: ParseObject,
    trip: ParseObject,
    user: ParseUser,
    email: boolean,
  ) {
    if (email && !withinBudget(`mail:${user.id}`, DAILY_EMAILS, DAY))
      throw new Parse.Error(Parse.Error.CONNECTION_FAILED, 'Too many emails today.');
    const { token, hash } = newLinkToken();
    ask.set('tokenHash', hash);
    await ask.save(null, master);
    const url = `${deps.config.WEB_URL}/${emailLocale(ask.get('locale'))}/q/${token}`;
    if (email) {
      ask.set('emailed', await sendMail('venueAsk', ask, request, trip, url));
      await ask.save(null, master);
    }
    // The plain link is returned once and never stored.
    return { url, emailed: ask.get('emailed') === true };
  }

  async function addAsks(
    request: ParseObject,
    trip: ParseObject,
    venues: Venue[],
    user: ParseUser,
  ) {
    const before = (await asksOf(request)).length;
    const asks = venues.map((venue, i) => {
      const ask = new Parse.Object('VenueAsk');
      ask.set({
        trip,
        request,
        ...venue,
        order: before + i,
        emailed: false,
        tokenHash: newLinkToken().hash,
      });
      ask.setACL(new Parse.ACL());
      return ask;
    });
    await Parse.Object.saveAll(asks, master);
    await mapLimit(asks, 4, (ask) => connect(ask, request, trip, user, true));
    await audit(Parse, {
      trip,
      actorType: 'user',
      actor: user.id,
      action: 'venues.asked',
      target: `${request.id}: ${asks.length}`,
    });
  }

  const ownRequest = async (requestId: string, user: ParseUser) => {
    const access = await objectAccess(Parse, 'VenueRequest', requestId, user);
    if (!access.isOrganizer) throw forbidden('Only organizers ask venues.');
    return { trip: access.trip, member: access.member, request: access.object };
  };
  const ownAsk = async (askId: string, user: ParseUser) => {
    const access = await objectAccess(Parse, 'VenueAsk', askId, user);
    if (!access.isOrganizer) throw forbidden('Only organizers ask venues.');
    const request = await (access.object.get('request') as ParseObject).fetch(master);
    return { trip: access.trip, member: access.member, ask: access.object, request };
  };
  const assertOpen = (request: ParseObject) => {
    if (request.get('state') !== 'open' || closesAt(request) < new Date())
      throw invalid('VENUE_REQUEST_CLOSED');
  };

  // --- Organizers -------------------------------------------------------------

  Parse.Cloud.define('askVenues', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId, activityId, venues, ...input } = parseInput(
      askVenuesInputSchema,
      request.params,
    );
    const { trip, member } = await organizerAccess(Parse, tripId, user);
    assertWritable(trip);
    const startAt = new Date(input.startAt);
    if (startAt <= new Date()) throw invalid('startAt: The date is in the past');
    let activity: ParseObject | null = null;
    if (activityId) {
      activity = await new Parse.Query('Activity')
        .equalTo('trip', trip)
        .get(activityId, master)
        .catch(() => null);
      if (!activity) throw invalid('activityId: Pick a step from this trip');
    }
    return alone(trip.id!, async () => {
      const open = await new Parse.Query('VenueRequest')
        .equalTo('trip', trip)
        .equalTo('state', 'open')
        .greaterThan('startAt', new Date(Date.now() - VENUE_LINK_DAYS * DAY))
        .count(master);
      if (open >= MAX_OPEN_VENUE_REQUESTS) throw invalid('TOO_MANY_VENUE_REQUESTS');
      const row = new Parse.Object('VenueRequest');
      row.set({
        trip,
        ...(activity ? { activity } : {}),
        title: input.title,
        startAt,
        people: input.people,
        ...(input.budget ? { budget: input.budget } : {}),
        wishes: input.wishes,
        withNeeds: input.withNeeds,
        contact: {
          ...input.contact,
          name: input.contact.name || (member.get('displayName') as string),
        },
        state: 'open',
        createdBy: user,
      });
      row.setACL(new Parse.ACL());
      await row.save(null, master);
      await addAsks(row, trip, venues, user);
      return { requestId: row.id };
    });
  });

  Parse.Cloud.define('addVenues', async (request) => {
    const user = requireUser(Parse, request.user);
    const { requestId, venues } = parseInput(addVenuesInputSchema, request.params);
    const { trip, request: row } = await ownRequest(requestId, user);
    assertWritable(trip);
    return alone(row.id!, async () => {
      assertOpen(await row.fetch(master));
      const asked = new Set((await asksOf(row)).map((a) => a.get('email') as string));
      const fresh = venues.filter((v) => !asked.has(v.email));
      if (asked.size + fresh.length > MAX_VENUES) throw invalid('venues: At most 8 venues');
      if (fresh.length) await addAsks(row, trip, fresh, user);
      return { added: fresh.length };
    });
  });

  /** A new link for a venue that lost its own, by email or to hand over in another way. */
  Parse.Cloud.define('venueLink', async (request) => {
    const user = requireUser(Parse, request.user);
    const { askId, sendEmail } = parseInput(venueLinkInputSchema, request.params);
    const { trip, ask, request: row } = await ownAsk(askId, user);
    assertWritable(trip);
    assertOpen(row);
    return connect(ask, row, trip, user, sendEmail);
  });

  Parse.Cloud.define('venueRequests', async (request): Promise<VenueRequestRow[]> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(venueRequestsInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const rows = await new Parse.Query('VenueRequest')
      .equalTo('trip', trip)
      .descending('createdAt')
      .limit(100)
      .find(master);
    const asks = await findAll(new Parse.Query('VenueAsk').equalTo('trip', trip));
    return mapLimit(rows, 4, async (row) => {
      // Organizers compare menus against what members share with them.
      const needs = (await tableOf(row, trip))
        .filter((m) => m.consent?.organizers && !m.consent.withdrawnAt)
        .map((m) => m.snapshot ?? {})
        .filter(eats);
      return {
        id: row.id!,
        activityId: (row.get('activity') as ParseObject | undefined)?.id ?? null,
        title: row.get('title') as string,
        startAt: (row.get('startAt') as Date).toISOString(),
        people: row.get('people') as number,
        budget: (row.get('budget') as VenueMoney | undefined) ?? null,
        wishes: (row.get('wishes') as string | undefined) ?? '',
        withNeeds: row.get('withNeeds') === true,
        state: row.get('state') as RequestState,
        chosenAskId: (row.get('chosenAsk') as ParseObject | undefined)?.id ?? null,
        closesAt: closesAt(row).toISOString(),
        withNeedsCount: needs.length,
        asks: asks
          .filter((a) => (a.get('request') as ParseObject).id === row.id)
          .sort((a, b) => (a.get('order') as number) - (b.get('order') as number))
          .map((a): VenueAskRow => {
            const answer = (a.get('answer') as VenueAnswer | undefined) ?? null;
            const fits = answer?.can ? needs.map((n) => menuSuits(answer.courses, n)) : [];
            return {
              id: a.id!,
              name: a.get('name') as string,
              email: a.get('email') as string,
              locale: a.get('locale') as string,
              emailed: a.get('emailed') === true,
              openedAt: (a.get('openedAt') as Date | undefined)?.toISOString() ?? null,
              answeredAt: (a.get('answeredAt') as Date | undefined)?.toISOString() ?? null,
              answer,
              suits: fits.length && fits[0] !== null ? fits.filter(Boolean).length : null,
            };
          }),
      };
    });
  });

  /** The venue becomes a partner, its menu goes into the step, and the others are thanked. */
  Parse.Cloud.define('chooseVenue', async (request) => {
    const user = requireUser(Parse, request.user);
    const { askId } = parseInput(venueAskIdInputSchema, request.params);
    const { trip, member, ask, request: row } = await ownAsk(askId, user);
    assertWritable(trip);
    return alone(row.id!, async () => {
      assertOpen(await row.fetch(master));
      const answer = ask.get('answer') as VenueAnswer | undefined;
      if (answer && !answer.can) throw invalid('askId: This venue said no');
      const activity = row.get('activity')
        ? await new Parse.Query('Activity')
            .get((row.get('activity') as ParseObject).id!, master)
            .catch(() => null)
        : null;
      const name = ask.get('name') as string;
      const email = ask.get('email') as string;

      row.set({ state: 'chosen', chosenAsk: ask });
      await row.save(null, master);

      const partners = await new Parse.Query('Partner').equalTo('trip', trip).find(master);
      let partner = partners.find(
        (p) => (p.get('contact') as { email?: string } | undefined)?.email?.toLowerCase() === email,
      );
      if (!partner) {
        const type = activity?.get('type') as string | undefined;
        const types: Record<string, PartnerType> = { transport: 'transport', ticketed: 'other' };
        partner = new Parse.Object('Partner');
        const acl = new Parse.ACL();
        acl.setRoleReadAccess(`trip_${trip.id}_organizers`, true);
        partner.setACL(acl);
        partner.set({
          trip,
          name,
          type: (type && types[type]) || 'restaurant',
          contact: { email },
          locale: ask.get('locale'),
        });
        await partner.save(null, master);
      }

      let menuMoved = false;
      if (activity?.get('type') === 'meal') {
        const config = mealConfigSchema.parse(activity.get('config'));
        menuMoved = Boolean(answer?.courses.length);
        activity.set('config', {
          ...config,
          restaurant: { ...(config.restaurant ?? {}), name, email },
          ...(menuMoved ? { courses: answer!.courses, defaultChoice: undefined } : {}),
        });
        await activity.save(null, master);
        if (menuMoved) {
          await syncModuleActions(Parse, activity);
          await invalidateStaleChoices(Parse, deps, activity);
        }
        await recordChange(Parse, deps, {
          trip,
          activity,
          actorName: member.get('displayName') as string,
          kind: 'updated',
          diff: { config: [null, null] },
          activityTitle: activity.get('title') as TranslatableText,
        });
      }

      const others = (await asksOf(row)).filter((a) => a.id !== ask.id);
      await Promise.all([
        sendMail('venueChosen', ask, row, trip),
        thank(others, row, trip),
        audit(Parse, {
          trip,
          actorType: 'user',
          actor: user.id,
          action: 'venues.chosen',
          target: ask.id,
        }),
      ]);
      return { partnerId: partner.id, menuMoved };
    });
  });

  /** Those who were asked and did not say no hear that it is decided. */
  const thank = (asks: ParseObject[], row: ParseObject, trip: ParseObject) =>
    mapLimit(
      asks.filter(
        (a) => a.get('emailed') && (a.get('answer') as VenueAnswer | undefined)?.can !== false,
      ),
      4,
      (a) => sendMail('venueClosed', a, row, trip),
    );

  Parse.Cloud.define('closeVenueRequest', async (request) => {
    const user = requireUser(Parse, request.user);
    const { requestId } = parseInput(venueRequestIdInputSchema, request.params);
    const { trip, request: row } = await ownRequest(requestId, user);
    return alone(row.id!, async () => {
      assertOpen(await row.fetch(master));
      row.set('state', 'closed');
      await row.save(null, master);
      await thank(await asksOf(row), row, trip);
      return { closed: true };
    });
  });

  /** Takes a request that is over off the list, with its links and answers. */
  Parse.Cloud.define('deleteVenueRequest', async (request) => {
    const user = requireUser(Parse, request.user);
    const { requestId } = parseInput(venueRequestIdInputSchema, request.params);
    const { request: row } = await ownRequest(requestId, user);
    if (row.get('state') === 'open' && closesAt(row) >= new Date())
      throw invalid('requestId: Close the request first');
    await Parse.Object.destroyAll(await asksOf(row), master);
    await row.destroy(master);
    return { deleted: true };
  });

  // --- The venue's page, without an account -------------------------------------

  async function openAsk(token: string) {
    const tokenHash = hashToken(token);
    if (!withinBudget(tokenHash, 40))
      throw new Parse.Error(Parse.Error.CONNECTION_FAILED, 'Too many requests. Try again soon.');
    const ask = await new Parse.Query('VenueAsk')
      .equalTo('tokenHash', tokenHash)
      .include('request')
      .include('trip')
      .first(master);
    const row = ask?.get('request') as ParseObject | undefined;
    const trip = ask?.get('trip') as ParseObject | undefined;
    if (!ask || !row?.get('startAt') || !trip || closesAt(row) < new Date())
      throw invalid('LINK_INVALID');
    if (trip.get('status') === 'archived') throw invalid('LINK_INVALID');
    return { ask, row, trip };
  }

  const stateFor = (ask: ParseObject, row: ParseObject): VenueView['state'] =>
    row.get('state') === 'chosen' &&
    (row.get('chosenAsk') as ParseObject | undefined)?.id !== ask.id
      ? 'closed'
      : (row.get('state') as RequestState);

  async function viewOf(ask: ParseObject, row: ParseObject, trip: ParseObject): Promise<VenueView> {
    const state = stateFor(ask, row);
    const activity = row.get('activity') as ParseObject | undefined;
    const step = activity
      ? await new Parse.Query('Activity').get(activity.id!, master).catch(() => null)
      : null;
    return {
      venue: ask.get('name') as string,
      title: row.get('title') as string,
      startAt: (row.get('startAt') as Date).toISOString(),
      timeZone: trip.get('timeZone') as string,
      people: row.get('people') as number,
      budget: (row.get('budget') as VenueMoney | undefined) ?? null,
      wishes: state === 'closed' ? '' : ((row.get('wishes') as string | undefined) ?? ''),
      meal: !step || step.get('type') === 'meal',
      // Only while they may need it: a venue that was not chosen sees no numbers any more.
      needs:
        row.get('withNeeds') === true && state !== 'closed'
          ? countNeeds(await tableOf(row, trip))
          : null,
      contact: (row.get('contact') as VenueView['contact'] | undefined) ?? {},
      closesAt: closesAt(row).toISOString(),
      state,
      answer: (ask.get('answer') as VenueAnswer | undefined) ?? null,
    };
  }

  Parse.Cloud.define('venueView', async (request): Promise<VenueView> => {
    const { token } = parseInput(venueViewInputSchema, request.params);
    const { ask, row, trip } = await openAsk(token);
    if (!ask.get('openedAt')) {
      ask.set('openedAt', new Date());
      await ask.save(null, master);
      await audit(Parse, {
        trip,
        actorType: 'partner',
        actor: ask.id,
        action: 'venues.opened',
        ipHash: hashIp(request.ip, salt),
      });
    }
    return viewOf(ask, row, trip);
  });

  Parse.Cloud.define('answerVenue', async (request): Promise<VenueView> => {
    const { token, answer } = parseInput(answerVenueInputSchema, request.params);
    const { ask, row, trip } = await openAsk(token);
    return alone(row.id!, async () => {
      await row.fetch(master);
      if (row.get('state') !== 'open') throw invalid('VENUE_REQUEST_CLOSED');
      const before = ask.get('answer') as VenueAnswer | undefined;
      ask.set({ answer, answeredAt: new Date() });
      await ask.save(null, master);
      // The bell rings for the first answer and for a changed mind, not for every comma.
      if (!before || before.can !== answer.can)
        await notify(Parse, deps, {
          users: await organizerUsers(Parse, trip),
          trip,
          kind: 'venue_answer',
          payload: {
            venue: ask.get('name') as string,
            what: row.get('title') as string,
            can: answer.can ? 'yes' : 'no',
            trip: pickText(trip.get('title') as TranslatableText, 'en'),
            tripId: trip.id,
          },
        });
      await audit(Parse, {
        trip,
        actorType: 'partner',
        actor: ask.id,
        action: 'venues.answered',
        ipHash: hashIp(request.ip, salt),
      });
      return viewOf(ask, row, trip);
    });
  });
}
