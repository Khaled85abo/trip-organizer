import {
  canReportLeg,
  deleteOwnJourneyInputSchema,
  homeLinkIdInputSchema,
  homeTripInputSchema,
  isLanguage,
  MAX_HOME_LINKS,
  MAX_OWN_JOURNEYS,
  newLocalId,
  OWN_LEG,
  reportHomeLegInputSchema,
  saveHomeLinkInputSchema,
  saveOwnJourneyInputSchema,
  showHomeLegInputSchema,
  type HomeLinkView,
  type HomeView,
  type OwnJourney,
} from '@trip-organizer/shared';
import {
  assertWritable,
  audit,
  findAll,
  keyedLock,
  master,
  requireUser,
  tripAccess,
  type ParseObject,
  type ParseUser,
} from '../context';
import { invalid, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';
import { endsOf, homeIsOn, journeyRow, legsOf } from './legs';
import { newSeed, tokenOf } from './tokens';

/**
 * The member's side of People at home (docs/plans/people-at-home.md): their
 * links, which journeys are shown, journeys of their own, and *I've landed*.
 * All of it is theirs alone: no organizer reads or changes any of it.
 */
export function registerHomeMember(Parse: ParseSdk, deps: CloudDeps) {
  const lock = keyedLock();

  /** Runs on the member's one row, one change at a time. */
  const change = async (member: ParseObject, edit: (row: ParseObject) => void | Promise<void>) => {
    const release = await lock(member.id!);
    try {
      let row = await journeyRow(Parse, member);
      if (!row) {
        row = new Parse.Object('HomeJourney') as ParseObject;
        row.set({ trip: member.get('trip'), tripMember: member, shown: {}, own: [], said: {} });
        row.setACL(new Parse.ACL());
      }
      await edit(row);
      await row.save(null, master);
    } finally {
      release();
    }
  };

  const open = async (tripId: string, user: ParseUser) => {
    const access = await tripAccess(Parse, tripId, user);
    assertWritable(access.trip);
    if (!homeIsOn(access.trip)) throw invalid('AT_HOME_OFF');
    return access;
  };

  /** A link of the caller's own; anybody else's answers like one that does not exist. */
  const ownLink = async (linkId: string, user: ParseUser) => {
    const notFound = () => new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Link not found.');
    const link = await new Parse.Query('HomeLink').get(linkId, master).catch(() => null);
    if (!link) throw notFound();
    const access = await tripAccess(Parse, (link.get('trip') as ParseObject).id!, user);
    if ((link.get('tripMember') as ParseObject).id !== access.member.id) throw notFound();
    return { ...access, link };
  };

  const log = (trip: ParseObject, user: ParseUser, action: string) =>
    audit(Parse, { trip, actorType: 'user', actor: user.id, action });

  Parse.Cloud.define('myHome', async (request): Promise<HomeView> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(homeTripInputSchema, request.params);
    const { trip, member } = await tripAccess(Parse, tripId, user);
    const [legs, links] = await Promise.all([
      legsOf(Parse, trip, member),
      findAll(new Parse.Query('HomeLink').equalTo('tripMember', member)),
    ]);
    const ends = endsOf(trip, legs);
    return {
      on: homeIsOn(trip) && ends > new Date(),
      ends: ends.toISOString(),
      legs,
      links: links
        .sort((a, b) => +a.createdAt! - +b.createdAt!)
        .map((link): HomeLinkView => {
          const locale = link.get('locale');
          return {
            id: link.id!,
            name: link.get('name') as string,
            locale: isLanguage(locale) ? locale : 'en',
            token: tokenOf(deps, 'link', link),
          };
        }),
    };
  });

  Parse.Cloud.define('saveHomeLink', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveHomeLinkInputSchema, request.params);
    if (input.linkId) {
      const { trip, link } = await ownLink(input.linkId, user);
      assertWritable(trip);
      link.set({ name: input.name, locale: input.locale });
      await link.save(null, master);
      return { linkId: link.id! };
    }
    const { trip, member } = await open(input.tripId, user);
    if (endsOf(trip, await legsOf(Parse, trip, member)) <= new Date())
      throw invalid('LINK_INVALID');
    const release = await lock(member.id!);
    try {
      const count = await new Parse.Query('HomeLink').equalTo('tripMember', member).count(master);
      if (count >= MAX_HOME_LINKS) throw invalid('TOO_MANY_HOME_LINKS');
      const link = new Parse.Object('HomeLink');
      link.set({
        trip,
        tripMember: member,
        name: input.name,
        locale: input.locale,
        ...newSeed(deps, 'link'),
      });
      link.setACL(new Parse.ACL());
      await link.save(null, master);
      await log(trip, user, 'home.link_made');
      return { linkId: link.id! };
    } finally {
      release();
    }
  });

  /** A new address for the same person: the old one stops, and so do the emails asked for on it. */
  Parse.Cloud.define('renewHomeLink', async (request) => {
    const user = requireUser(Parse, request.user);
    const { linkId } = parseInput(homeLinkIdInputSchema, request.params);
    const { trip, link } = await ownLink(linkId, user);
    if (!homeIsOn(trip)) throw invalid('AT_HOME_OFF');
    link.set(newSeed(deps, 'link'));
    await link.save(null, master);
    await Parse.Object.destroyAll(
      await findAll(new Parse.Query('HomeEmail').equalTo('link', link)),
      master,
    );
    await log(trip, user, 'home.link_renewed');
    return { linkId };
  });

  Parse.Cloud.define('deleteHomeLink', async (request) => {
    const user = requireUser(Parse, request.user);
    const { linkId } = parseInput(homeLinkIdInputSchema, request.params);
    const { trip, link } = await ownLink(linkId, user);
    await Parse.Object.destroyAll(
      await findAll(new Parse.Query('HomeEmail').equalTo('link', link)),
      master,
    );
    await link.destroy(master);
    await log(trip, user, 'home.link_ended');
    return { deleted: true };
  });

  Parse.Cloud.define('showHomeLeg', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(showHomeLegInputSchema, request.params);
    const { trip, member } = await open(input.tripId, user);
    const leg = (await legsOf(Parse, trip, member)).find((l) => l.id === input.legId);
    if (!leg) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Journey not found.');
    await change(member, (row) => {
      row.set('shown', { ...(row.get('shown') as object), [input.legId]: input.shown });
    });
    return { shown: input.shown };
  });

  Parse.Cloud.define('reportHomeLeg', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(reportHomeLegInputSchema, request.params);
    const { trip, member } = await open(input.tripId, user);
    const leg = (await legsOf(Parse, trip, member)).find((l) => l.id === input.legId);
    if (!leg) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Journey not found.');
    // When it was tapped, not when a phone without signal got it through; never in the future.
    const at = new Date(Math.min(Date.parse(input.at), Date.now()));
    if (input.on && !canReportLeg(leg, input.what, at)) throw invalid('LEG_NOT_NOW');
    const field = input.what === 'onboard' ? 'onboardAt' : 'arrivedAt';
    await change(member, (row) => {
      const said = { ...(row.get('said') as Record<string, Record<string, string>>) };
      const mine = { ...said[input.legId] };
      if (input.on) mine[field] = at.toISOString();
      else delete mine[field];
      row.set('said', { ...said, [input.legId]: mine });
    });
    return { on: input.on };
  });

  Parse.Cloud.define('saveOwnJourney', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId, id, ...journey } = parseInput(saveOwnJourneyInputSchema, request.params);
    const { member } = await open(tripId, user);
    const saved: OwnJourney = { id: id ?? newLocalId(), ...journey };
    await change(member, (row) => {
      const own = (row.get('own') ?? []) as OwnJourney[];
      if (id && !own.some((j) => j.id === id))
        throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Journey not found.');
      if (!id && own.length >= MAX_OWN_JOURNEYS) throw invalid('TOO_MANY_JOURNEYS');
      row.set('own', id ? own.map((j) => (j.id === id ? saved : j)) : [...own, saved]);
    });
    return { id: saved.id };
  });

  Parse.Cloud.define('deleteOwnJourney', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId, id } = parseInput(deleteOwnJourneyInputSchema, request.params);
    const { member } = await tripAccess(Parse, tripId, user);
    await change(member, (row) => {
      const legId = OWN_LEG + id;
      const without = (key: string) => {
        const { [legId]: _, ...rest } = (row.get(key) ?? {}) as Record<string, unknown>;
        row.set(key, rest);
      };
      row.set(
        'own',
        ((row.get('own') ?? []) as OwnJourney[]).filter((j) => j.id !== id),
      );
      without('shown');
      without('said');
    });
    return { deleted: true };
  });
}
