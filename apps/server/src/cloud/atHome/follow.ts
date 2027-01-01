import {
  followEmailInputSchema,
  followMailInputSchema,
  followViewInputSchema,
  MAX_HOME_EMAILS,
  setFollowMailInputSchema,
  type FollowMailView,
  type FollowView,
} from '@trip-organizer/shared';
import { emailLocale, renderEmail } from '../../email/templates';
import { newBudget } from '../budget';
import { firstNameOf, hashToken, keyedLock, master, type ParseObject } from '../context';
import { invalid, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';
import { endsOf, followLeg, homeIsOn, legsOf, shownLegs } from './legs';
import { newSeed, tokenOf } from './tokens';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** A first email nobody answers is forgotten after this, with the address. */
const ASKED_MS = 2 * DAY;
/** The same address again: not before this, and not for ever. */
const ASK_AGAIN_MS = 10 * MINUTE;
const MAX_ASKS = 3;
/** First emails to one address in two days, whoever's page asks for them. */
const MAX_ASKS_PER_ADDRESS = 5;

const withinBudget = newBudget();

export const themeOf = (trip: ParseObject) =>
  (trip.get('theme') as { id?: string } | undefined)?.id ?? 'home';

/**
 * What those at home open, without an account (docs/plans/people-at-home.md,
 * sections 2 and 5): the journeys of one member, and emails for whoever asks
 * for them there and then says yes once more from their own inbox.
 */
export function registerFollow(Parse: ParseSdk, deps: CloudDeps) {
  const lock = keyedLock();
  const guard = (ip: string | undefined, key: string, perIp: number, perKey: number) => {
    if (!withinBudget(`ip:${perIp}:${ip ?? ''}`, perIp) || !withinBudget(key, perKey))
      throw new Parse.Error(Parse.Error.CONNECTION_FAILED, 'Too many requests. Try again soon.');
  };

  /** A link's trip and member while it lasts; the same answer for every link that does not work. */
  const openLink = async (link: ParseObject | undefined | null) => {
    const trip = link?.get('trip') as ParseObject | undefined;
    const member = link?.get('tripMember') as ParseObject | undefined;
    if (!link || !trip?.get('endDate') || !member?.get('role') || !homeIsOn(trip))
      throw invalid('LINK_INVALID');
    const legs = await legsOf(Parse, trip, member);
    if (endsOf(trip, legs) <= new Date()) throw invalid('LINK_INVALID');
    return { link, trip, member, legs };
  };
  const linkBy = (token: string) =>
    new Parse.Query('HomeLink')
      .equalTo('tokenHash', hashToken(token))
      .include(['trip', 'tripMember'])
      .first(master)
      .then(openLink);

  Parse.Cloud.define('followView', async (request): Promise<FollowView> => {
    const { token } = parseInput(followViewInputSchema, request.params);
    guard(request.ip, `view:${hashToken(token)}`, 120, 60);
    const { trip, member, legs } = await linkBy(token);
    return {
      name: firstNameOf(member),
      themeId: themeOf(trip),
      now: new Date().toISOString(),
      legs: shownLegs(legs).map(followLeg),
    };
  });

  /**
   * Asks the address whether it wants the emails. The answer is the same
   * whether it has them already, was asked a moment ago, or is asked now: the
   * page must not tell who else follows.
   */
  Parse.Cloud.define('followEmail', async (request) => {
    const input = parseInput(followEmailInputSchema, request.params);
    guard(request.ip, `mail:${hashToken(input.token)}`, 10, 10);
    const { link, trip, member } = await linkBy(input.token);
    const email = input.email.toLowerCase();
    const now = new Date();
    const release = await lock(link.id!);
    try {
      let row = await new Parse.Query('HomeEmail')
        .equalTo('link', link)
        .equalTo('email', email)
        .first(master);
      if (row?.get('status') === 'on') return { asked: true };
      if (
        row &&
        (+(row.get('askedAt') as Date) > +now - ASK_AGAIN_MS ||
          (row.get('asks') as number) >= MAX_ASKS)
      )
        return { asked: true };
      const count = await new Parse.Query('HomeEmail').equalTo('link', link).count(master);
      if (!row && count >= MAX_HOME_EMAILS) throw invalid('TOO_MANY_HOME_EMAILS');
      const asking = await new Parse.Query('HomeEmail')
        .equalTo('email', email)
        .equalTo('status', 'asked')
        .count(master);
      if (!row && asking >= MAX_ASKS_PER_ADDRESS) return { asked: true };

      const asks = ((row?.get('asks') as number | undefined) ?? 0) + 1;
      if (!row) {
        row = new Parse.Object('HomeEmail') as ParseObject;
        row.set({ trip, tripMember: member, link, email, status: 'asked', told: {} });
        row.set(newSeed(deps, 'mail'));
        row.setACL(new Parse.ACL());
      }
      row.set({
        locale: input.locale,
        timeZone: input.timeZone,
        askedAt: now,
        asks,
        purgeAt: new Date(+now + ASKED_MS),
      });
      await row.save(null, master);
      const locale = emailLocale(input.locale);
      const message = renderEmail({
        kind: 'followAsk',
        to: email,
        locale,
        themeId: themeOf(trip),
        link: `${deps.config.WEB_URL}/${locale}/follow/mail/${tokenOf(deps, 'mail', row)}`,
        params: { name: firstNameOf(member) },
      });
      try {
        await deps.mailer.send(message);
      } catch {
        // Not sent: they may ask again at once.
        row.set({ askedAt: new Date(0), asks: asks - 1 });
        await row.save(null, master);
        throw new Parse.Error(Parse.Error.CONNECTION_FAILED, 'The email could not be sent.');
      }
      return { asked: true };
    } finally {
      release();
    }
  });

  const mailBy = async (token: string, ip: string | undefined) => {
    const tokenHash = hashToken(token);
    guard(ip, `mail:${tokenHash}`, 30, 20);
    const row = await new Parse.Query('HomeEmail').equalTo('tokenHash', tokenHash).first(master);
    if (!row) throw invalid('LINK_INVALID');
    return row;
  };

  /** The page behind an email's links: whose journeys, which address, on or off. */
  Parse.Cloud.define('followMail', async (request): Promise<FollowMailView> => {
    const { token } = parseInput(followMailInputSchema, request.params);
    const row = await mailBy(token, request.ip);
    const link = await new Parse.Query('HomeLink')
      .include(['trip', 'tripMember'])
      .get((row.get('link') as ParseObject).id!, master)
      .catch(() => null);
    const { trip, member } = await openLink(link);
    return {
      name: firstNameOf(member),
      themeId: themeOf(trip),
      email: (row.get('email') as string).replace(/^(.)[^@]*/, '$1***'),
      on: row.get('status') === 'on',
    };
  });

  Parse.Cloud.define('setFollowMail', async (request) => {
    const { token, on } = parseInput(setFollowMailInputSchema, request.params);
    const row = await mailBy(token, request.ip);
    if (!on) {
      // Off means forgotten: the address goes with it.
      await row.destroy(master);
      return { on };
    }
    if (row.get('status') !== 'on') {
      row.set({ status: 'on', confirmedAt: new Date() });
      row.unset('purgeAt');
      await row.save(null, master);
    }
    return { on };
  });
}
