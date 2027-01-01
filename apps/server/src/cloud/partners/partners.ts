import {
  createPartnerLinkInputSchema,
  DEFAULT_LINK_GRACE_DAYS,
  MAX_PIN_ATTEMPTS,
  menuSchema,
  objectIdSchema,
  partnerPinSchema,
  partnerStatusKinds,
  partnerTokenSchema,
  pickText,
  savePartnerInputSchema,
  touchesNextHours,
  type PartnerScope,
  type TranslatableText,
} from '@trip-organizer/shared';
import { z } from 'zod';
import { emailLocale, formatDateTime, renderEmail } from '../../email/templates';
import { invalidateStaleChoices, syncModuleActions } from '../activities/activities';
import { recordChange } from '../changes';
import {
  assertWritable,
  audit,
  hashIp,
  hashToken,
  master,
  newLinkToken,
  organizerAccess,
  organizerUsers,
  type ParseObject,
  type ParseUser,
  requireUser,
  stepAudience,
} from '../context';
import { newBudget } from '../budget';
import { invalid, parseInput } from '../errors';
import { notify } from '../notify';
import { hashPin, verifyPin } from './pin';
import { diffDigests, digestOf, projectActivity, type Digest } from './projection';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Partners (ADR-0004, docs/06-architecture.md#partner-flow). Organizers manage
 * partners and links; partners reach data only through `partnerView` and
 * `partnerAction`, which check the token, expiry, revocation, PIN and scope on
 * every call and write the audit log.
 */
const DAY = 24 * 3600_000;
const MAX_LINK_AFTER_LAST_DAYS = 30;
const PARTNER_PAGE = (locale: string, token: string, base: string) =>
  `${base}/${locale}/p/${token}`;

/**
 * A small per-token budget on top of Parse's per-IP limits: the partner page
 * polls once a minute. PIN guessing is bounded by the link's own count, not this.
 */
const withinBudget = newBudget();

function linkSummary(link: ParseObject) {
  const partner = link.get('partner') as ParseObject;
  return {
    id: link.id,
    partnerId: partner.id,
    activityIds: link.get('activities') as string[],
    scopes: link.get('scopes') as PartnerScope[],
    expiresAt: (link.get('expiresAt') as Date).toISOString(),
    revokedAt: (link.get('revokedAt') as Date | undefined)?.toISOString() ?? null,
    lastViewedAt: (link.get('lastViewedAt') as Date | undefined)?.toISOString() ?? null,
    viewCount: (link.get('viewCount') as number) ?? 0,
    hasPin: Boolean(link.get('pinHash')),
    locked: ((link.get('failedPinAttempts') as number) ?? 0) >= MAX_PIN_ATTEMPTS,
    createdAt: link.createdAt?.toISOString() ?? null,
  };
}

async function loadLinkedActivities(Parse: ParseSdk, trip: ParseObject, ids: string[]) {
  const rows = await new Parse.Query('Activity')
    .equalTo('trip', trip)
    .containedIn('objectId', ids)
    .ascending('startAt')
    .find(master);
  return rows;
}

export function registerPartners(Parse: ParseSdk, deps: CloudDeps) {
  const salt = deps.config.PARSE_MASTER_KEY;

  // --- Organizer side -------------------------------------------------------

  Parse.Cloud.define('savePartner', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(savePartnerInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);
    let partner: ParseObject;
    if (input.partnerId) {
      const found = await new Parse.Query('Partner')
        .equalTo('trip', trip)
        .get(input.partnerId, master)
        .catch(() => null);
      if (!found) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Partner not found.');
      partner = found;
    } else {
      partner = new Parse.Object('Partner');
      const acl = new Parse.ACL();
      acl.setRoleReadAccess(`trip_${trip.id}_organizers`, true);
      partner.setACL(acl);
    }
    partner.set({
      trip,
      name: input.name,
      type: input.type,
      contact: input.contact,
      locale: input.locale,
    });
    await partner.save(null, master);
    return { partnerId: partner.id };
  });

  Parse.Cloud.define('deletePartner', async (request) => {
    const user = requireUser(Parse, request.user);
    const { partnerId } = parseInput(z.object({ partnerId: objectIdSchema }), request.params);
    const partner = await new Parse.Query('Partner').get(partnerId, master).catch(() => null);
    if (!partner) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Partner not found.');
    await organizerAccess(Parse, (partner.get('trip') as ParseObject).id!, user);
    const links = await new Parse.Query('PartnerLink').equalTo('partner', partner).find(master);
    await Parse.Object.destroyAll(links, master);
    await partner.destroy(master);
    return { deleted: true };
  });

  Parse.Cloud.define('createPartnerLink', async (request) => {
    const user = requireUser(Parse, request.user);
    const { sendEmail, ...params } = (request.params ?? {}) as Record<string, unknown>;
    const input = parseInput(createPartnerLinkInputSchema, params);
    const partner = await new Parse.Query('Partner').get(input.partnerId, master).catch(() => null);
    if (!partner) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Partner not found.');
    const { trip, member } = await organizerAccess(
      Parse,
      (partner.get('trip') as ParseObject).id!,
      user,
    );
    assertWritable(trip);
    const activities = await loadLinkedActivities(Parse, trip, input.activityIds);
    if (activities.length !== new Set(input.activityIds).size)
      throw invalid('activityIds: Pick activities from this trip');

    const lastEnd = Math.max(
      ...activities.map((a) => ((a.get('endAt') ?? a.get('startAt')) as Date).getTime()),
    );
    const expiresAt = input.expiresAt
      ? new Date(input.expiresAt)
      : new Date(lastEnd + DEFAULT_LINK_GRACE_DAYS * DAY);
    if (expiresAt <= new Date()) throw invalid('expiresAt: The link would already have expired');
    // At most a month after the last activity it shows: links do not outlive their use (S37).
    if (expiresAt.getTime() > lastEnd + MAX_LINK_AFTER_LAST_DAYS * DAY)
      throw invalid('expiresAt: At most 30 days after the last activity');

    const { token, hash } = newLinkToken();
    const link = new Parse.Object('PartnerLink');
    link.set({
      trip,
      partner,
      activities: activities.map((a) => a.id),
      scopes: input.scopes,
      tokenHash: hash,
      expiresAt,
      viewCount: 0,
      failedPinAttempts: 0,
      organizerContact: {
        name: input.organizerContact.name ?? (member.get('displayName') as string),
        ...input.organizerContact,
      },
      createdBy: user,
    });
    if (input.pin) link.set('pinHash', await hashPin(input.pin));
    link.setACL(new Parse.ACL());
    await link.save(null, master);
    await audit(Parse, {
      trip,
      actorType: 'user',
      actor: user.id,
      action: 'partner.link_created',
      target: link.id,
    });

    const locale = emailLocale(partner.get('locale'));
    const url = PARTNER_PAGE(locale, token, deps.config.WEB_URL);
    const contactEmail = (partner.get('contact') as { email?: string } | undefined)?.email;
    let emailed = false;
    if (sendEmail === true && contactEmail) {
      const tripTitle = pickText(trip.get('title') as TranslatableText, locale);
      const timeZone = trip.get('timeZone') as string;
      await deps.mailer
        .send(
          renderEmail({
            kind: 'partnerLink',
            to: contactEmail,
            locale,
            themeId: (trip.get('theme') as { id: string }).id,
            link: url,
            withPin: Boolean(input.pin),
            params: {
              trip: tripTitle,
              organizer: (member.get('displayName') as string) || '',
              activity: activities
                .map((a) => pickText(a.get('title') as TranslatableText, locale))
                .join(', '),
              expires: formatDateTime(expiresAt, locale, timeZone),
            },
          }),
        )
        .then(() => (emailed = true))
        .catch(() => undefined);
    }
    // The plain token is returned once and never stored.
    return { link: linkSummary(link), token, url, emailed };
  });

  Parse.Cloud.define('listPartnerLinks', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(z.object({ tripId: objectIdSchema }), request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const links = await new Parse.Query('PartnerLink')
      .equalTo('trip', trip)
      .descending('createdAt')
      .limit(500)
      .find(master);
    return links.map(linkSummary);
  });

  async function organizerLink(user: ParseUser, linkId: string) {
    const link = await new Parse.Query('PartnerLink').get(linkId, master).catch(() => null);
    if (!link) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Link not found.');
    const access = await organizerAccess(Parse, (link.get('trip') as ParseObject).id!, user);
    return { link, ...access };
  }

  Parse.Cloud.define('revokePartnerLink', async (request) => {
    const user = requireUser(Parse, request.user);
    const { linkId } = parseInput(z.object({ linkId: objectIdSchema }), request.params);
    const { link, trip } = await organizerLink(user, linkId);
    link.set('revokedAt', new Date());
    await link.save(null, master);
    await audit(Parse, {
      trip,
      actorType: 'user',
      actor: user.id,
      action: 'partner.link_revoked',
      target: link.id,
    });
    return linkSummary(link);
  });

  /** A new token for the same link (the old one stops working), and a fresh PIN counter. */
  Parse.Cloud.define('regeneratePartnerLink', async (request) => {
    const user = requireUser(Parse, request.user);
    const { linkId, pin } = parseInput(
      z.object({
        linkId: objectIdSchema,
        pin: partnerPinSchema.optional(),
      }),
      request.params,
    );
    const { link, trip } = await organizerLink(user, linkId);
    assertWritable(trip);
    if (link.get('revokedAt')) throw invalid('LINK_INVALID');
    if (link.get('pinHash') && !pin) throw invalid('pin: Links that show names need a PIN');
    const { token, hash } = newLinkToken();
    link.set({ tokenHash: hash, failedPinAttempts: 0 });
    if (pin) link.set('pinHash', await hashPin(pin));
    await link.save(null, master);
    await audit(Parse, {
      trip,
      actorType: 'user',
      actor: user.id,
      action: 'partner.link_regenerated',
      target: link.id,
    });
    const partner = await (link.get('partner') as ParseObject).fetch(master);
    const url = PARTNER_PAGE(emailLocale(partner.get('locale')), token, deps.config.WEB_URL);
    return { link: linkSummary(link), token, url };
  });

  // --- Partner side ---------------------------------------------------------

  const viewInput = z.object({
    token: partnerTokenSchema,
    pin: z.string().max(8).optional(),
    /** Background refreshes (polling) are not separate views in the audit log. */
    refresh: z.boolean().default(false),
  });

  /** Checks a partner token (and PIN) and returns the live link. Throws a stable reason otherwise. */
  async function openLink(input: { token: string; pin?: string | undefined }, ip?: string) {
    const tokenHash = hashToken(input.token);
    if (!withinBudget(tokenHash, 60)) {
      throw new Parse.Error(Parse.Error.CONNECTION_FAILED, 'Too many requests. Try again soon.');
    }
    const link = await new Parse.Query('PartnerLink')
      .equalTo('tokenHash', tokenHash)
      .include('partner')
      .include('trip')
      .first(master);
    if (!link || link.get('revokedAt') || (link.get('expiresAt') as Date) < new Date())
      throw invalid('LINK_INVALID');
    const trip = link.get('trip') as ParseObject;
    // An archived trip is over: its links close with it (security-review-2.md, S37).
    if (trip.get('status') === 'archived') throw invalid('LINK_INVALID');
    const pinHash = link.get('pinHash') as string | undefined;
    if (pinHash) {
      if (((link.get('failedPinAttempts') as number) ?? 0) >= MAX_PIN_ATTEMPTS)
        throw invalid('LINK_LOCKED');
      if (!input.pin) throw invalid('PIN_REQUIRED');
      // Count the try before checking it, as signInWithCode does: `increment` is
      // atomic and the save returns the new count, so parallel guesses cannot
      // all slip under the limit (docs/plans/security-review.md, S5).
      link.increment('failedPinAttempts');
      await link.save(null, master);
      const tries = link.get('failedPinAttempts') as number;
      if (tries > MAX_PIN_ATTEMPTS) throw invalid('LINK_LOCKED');
      if (await verifyPin(input.pin, pinHash)) {
        // The right PIN: this try was not a failure. Failures are never wiped,
        // or the partner page's own polling would hand a guesser fresh tries
        // every minute; regenerating the link starts the count again.
        link.increment('failedPinAttempts', -1);
        await link.save(null, master);
      } else {
        await audit(Parse, {
          trip,
          actorType: 'partner',
          actor: link.id,
          action: 'partner.pin_failed',
          ipHash: hashIp(ip, salt),
        });
        if (tries === MAX_PIN_ATTEMPTS) {
          deps.logger.warn({ linkId: link.id }, 'Partner link locked after failed PIN attempts');
          await notify(Parse, deps, {
            users: await organizerUsers(Parse, trip),
            trip,
            kind: 'partner_status',
            payload: {
              partner: (link.get('partner') as ParseObject).get('name') as string,
              tripId: trip.id,
              locked: 'yes',
            },
          });
          throw invalid('LINK_LOCKED');
        }
        throw invalid('PIN_INVALID');
      }
    }
    return { link, trip, partner: link.get('partner') as ParseObject };
  }

  async function buildView(link: ParseObject, trip: ParseObject) {
    const scopes = link.get('scopes') as PartnerScope[];
    const activities = await loadLinkedActivities(Parse, trip, link.get('activities') as string[]);
    const projections = [];
    for (const activity of activities)
      projections.push(await projectActivity(Parse, trip, activity, scopes));
    return { scopes, projections };
  }

  /** The partner's page, with what is new to them since the digest they last confirmed. */
  function pageOf(
    { link, trip, partner }: { link: ParseObject; trip: ParseObject; partner: ParseObject },
    { scopes, projections }: Awaited<ReturnType<typeof buildView>>,
  ) {
    const settings = (trip.get('settings') ?? {}) as { contacts?: unknown[] };
    return {
      trip: {
        title: trip.get('title') as TranslatableText,
        timeZone: trip.get('timeZone') as string,
        theme: trip.get('theme') as { id: string },
        emoji: (trip.get('emoji') as string | undefined) ?? null,
        startDate: (trip.get('startDate') as Date).toISOString(),
        endDate: (trip.get('endDate') as Date).toISOString(),
      },
      partner: { name: partner.get('name') as string, type: partner.get('type') as string },
      organizerContact: (link.get('organizerContact') ?? {}) as Record<string, string>,
      tripContacts: settings.contacts ?? [],
      scopes,
      expiresAt: (link.get('expiresAt') as Date).toISOString(),
      activities: projections,
      changes: diffDigests(
        link.get('lastViewedDigest') as Digest | undefined,
        digestOf(projections),
      ),
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * *See their page* (docs/plans/close-at-hand.md, section 3): what a link shows, for the
   * organizers who made it. It needs neither the token, which nobody keeps, nor the PIN, and
   * leaves no trace the partner or the link's own count would show.
   */
  Parse.Cloud.define('partnerPreview', async (request) => {
    const user = requireUser(Parse, request.user);
    const { linkId } = parseInput(z.object({ linkId: objectIdSchema }), request.params);
    const { link, trip } = await organizerLink(user, linkId);
    // Exactly as closed as it is to the partner.
    if (
      link.get('revokedAt') ||
      (link.get('expiresAt') as Date) < new Date() ||
      trip.get('status') === 'archived'
    )
      throw invalid('LINK_INVALID');
    const partner = await (link.get('partner') as ParseObject).fetch(master);
    const page = pageOf({ link, trip, partner }, await buildView(link, trip));
    await audit(Parse, {
      trip,
      actorType: 'user',
      actor: user.id,
      action: 'partner.link_previewed',
      target: link.id,
    });
    return page;
  });

  Parse.Cloud.define('partnerView', async (request) => {
    const input = parseInput(viewInput, request.params);
    const { link, trip, partner } = await openLink(input, request.ip);
    const view = await buildView(link, trip);
    const page = pageOf({ link, trip, partner }, view);

    link.set('lastViewedAt', new Date());
    if (!input.refresh) link.increment('viewCount');
    if (!link.get('lastViewedDigest')) link.set('lastViewedDigest', digestOf(view.projections));
    await link.save(null, master);
    if (!input.refresh) {
      await audit(Parse, {
        trip,
        actorType: 'partner',
        actor: link.id,
        action: 'partner.view',
        ipHash: hashIp(request.ip, salt),
      });
    }
    return page;
  });

  const actionInput = z.discriminatedUnion('action', [
    z.object({ action: z.literal('seen') }),
    z.object({
      action: z.literal('menu.publish'),
      activityId: objectIdSchema,
      courses: menuSchema,
    }),
    z.object({
      action: z.literal('status.post'),
      activityId: objectIdSchema,
      kind: z.enum(partnerStatusKinds),
      text: z.string().trim().max(160).optional(),
      delayMinutes: z.number().int().min(1).max(600).optional(),
    }),
  ]);

  Parse.Cloud.define('partnerAction', async (request) => {
    const base = parseInput(viewInput, request.params);
    const input = parseInput(actionInput, request.params);
    const { link, trip, partner } = await openLink(base, request.ip);
    assertWritable(trip);
    const scopes = link.get('scopes') as PartnerScope[];
    const partnerName = partner.get('name') as string;
    const ipHash = hashIp(request.ip, salt);

    if (input.action === 'seen') {
      const { projections } = await buildView(link, trip);
      link.set('lastViewedDigest', digestOf(projections));
      await link.save(null, master);
      return { ok: true };
    }

    if (!(link.get('activities') as string[]).includes(input.activityId))
      throw invalid('LINK_INVALID');
    const activity = await new Parse.Query('Activity').get(input.activityId, master);
    const needed: PartnerScope = input.action === 'menu.publish' ? 'menu:write' : 'status:write';
    if (!scopes.includes(needed))
      throw new Parse.Error(Parse.Error.OPERATION_FORBIDDEN, 'Not allowed.');
    const title = activity.get('title') as TranslatableText;

    if (input.action === 'menu.publish') {
      if (activity.get('type') !== 'meal') throw invalid('This activity has no menu.');
      activity.set('config', { ...(activity.get('config') as object), courses: input.courses });
      await activity.save(null, master);
      await syncModuleActions(Parse, activity);
      await invalidateStaleChoices(Parse, deps, activity);
      await recordChange(Parse, deps, {
        trip,
        activity,
        actorName: partnerName,
        kind: 'updated',
        diff: { config: [null, null] },
        activityTitle: title,
      });
      const tripTitle = trip.get('title') as TranslatableText;
      await notify(Parse, deps, {
        users: await organizerUsers(Parse, trip),
        trip,
        kind: 'menu_published',
        payload: {
          partner: partnerName,
          activity: title,
          trip: tripTitle,
          tripId: trip.id,
          activityId: activity.id,
        },
        email: {
          kind: 'menuPublished',
          path: `/trips/${trip.id}/plan`,
          params: (locale) => ({
            partner: partnerName,
            activity: pickText(title, locale),
            trip: pickText(tripTitle, locale),
          }),
        },
      });
    } else {
      const status = {
        kind: input.kind,
        ...(input.text ? { text: input.text } : {}),
        ...(input.delayMinutes ? { delayMinutes: input.delayMinutes } : {}),
        at: new Date().toISOString(),
        source: 'partner',
        by: partnerName,
      };
      activity.set('liveStatus', status);
      await activity.save(null, master);
      await recordChange(Parse, deps, {
        trip,
        activity,
        actorName: partnerName,
        kind: 'partner_status',
        diff: { liveStatus: [null, status] },
        activityTitle: title,
      });
      // Only those at the step: forty phones need not hear that eight kayakers' bus is late.
      const members = await stepAudience(Parse, trip, activity, 'attending');
      await notify(Parse, deps, {
        users: members.map((m) => m.get('user') as ParseUser),
        trip,
        kind: 'partner_status',
        urgent: touchesNextHours([
          { startAt: activity.get('startAt'), endAt: activity.get('endAt') },
        ]),
        startsAt: activity.get('startAt') as Date,
        payload: {
          partner: partnerName,
          activity: title,
          status: input.kind,
          text: input.text,
          delayMinutes: input.delayMinutes,
          tripId: trip.id,
          activityId: activity.id,
        },
      });
    }
    await audit(Parse, {
      trip,
      actorType: 'partner',
      actor: link.id,
      action: `partner.${input.action}`,
      target: activity.id,
      ipHash,
    });
    return { ok: true };
  });
}
