import {
  INVITATION_TTL_DAYS,
  invitationTokenSchema,
  inviteMembersInputSchema,
  maskEmail,
  objectIdSchema,
  intlLocale,
  pickText,
  type InvitableRole,
  type StoredFile,
  type TranslatableText,
} from '@trip-organizer/shared';
import { z } from 'zod';
import { urlExpiry } from '../../files/store';
import { emailLocale, formatDateRange, renderEmail } from '../../email/templates';
import {
  assertWritable,
  hashToken,
  master,
  newLinkToken,
  organizerAccess,
  organizerUsers,
  type ParseObject,
  type ParseUser,
  requireUser,
} from '../context';
import { invalid, parseInput } from '../errors';
import { notify } from '../notify';
import { addTripMember } from '../trips/membership';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Invitations (docs/06-architecture.md#invitation-flow). The plain token
 * exists only in the email; the database keeps its SHA-256 hash. Invitations
 * are master-only and reached through these functions.
 */
const DAY = 24 * 3600_000;

async function sendInvitation(
  Parse: ParseSdk,
  deps: CloudDeps,
  invitation: ParseObject,
  trip: ParseObject,
  organizerName: string,
) {
  const { token, hash } = newLinkToken();
  const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * DAY);
  invitation.set({ tokenHash: hash, expiresAt, status: 'sent', lastSentAt: new Date() });
  invitation.increment('sentCount');
  await invitation.save(null, master);

  const locale = emailLocale(invitation.get('locale'));
  const timeZone = trip.get('timeZone') as string;
  const title = pickText(trip.get('title') as TranslatableText, locale);
  await deps.mailer.send(
    renderEmail({
      kind: 'invitation',
      to: invitation.get('email') as string,
      locale,
      themeId: (trip.get('theme') as { id: string }).id,
      link: `${deps.config.WEB_URL}/${locale}/invite/${token}`,
      params: {
        organizer: organizerName,
        trip: title,
        dates: formatDateRange(
          trip.get('startDate') as Date,
          trip.get('endDate') as Date,
          locale,
          timeZone,
        ),
        expires: new Intl.DateTimeFormat(intlLocale(locale), {
          dateStyle: 'long',
          timeZone,
        }).format(expiresAt),
      },
    }),
  );
}

function invitationSummary(row: ParseObject) {
  const acceptedBy = row.get('acceptedBy') as ParseUser | undefined;
  return {
    id: row.id,
    email: row.get('email') as string,
    role: row.get('role') as InvitableRole,
    status: row.get('status') as string,
    expiresAt: (row.get('expiresAt') as Date).toISOString(),
    sentCount: (row.get('sentCount') as number) ?? 0,
    lastSentAt: (row.get('lastSentAt') as Date | undefined)?.toISOString() ?? null,
    acceptedByName: (acceptedBy?.get('displayName') as string | undefined) ?? null,
    acceptedByEmail: (acceptedBy?.get('email') as string | undefined) ?? null,
  };
}

async function findByToken(Parse: ParseSdk, token: string) {
  return new Parse.Query('Invitation')
    .equalTo('tokenHash', hashToken(token))
    .include('trip')
    .include('invitedBy')
    .first(master);
}

export function registerInvitations(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('inviteMembers', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(inviteMembersInputSchema, request.params);
    const { trip, member } = await organizerAccess(Parse, input.tripId, user);
    assertWritable(trip);
    const organizerName = (member.get('displayName') as string) || '';
    const emails = [...new Set(input.emails)];

    // People who already take part are skipped.
    const users = await new Parse.Query(Parse.User).containedIn('email', emails).find(master);
    const memberships = users.length
      ? await new Parse.Query('TripMember')
          .equalTo('trip', trip)
          .containedIn('user', users)
          .include('user')
          .find(master)
      : [];
    const alreadyMembers = new Set(
      memberships.map((m) => (m.get('user') as ParseUser).get('email') as string),
    );
    const existing = await new Parse.Query('Invitation')
      .equalTo('trip', trip)
      .containedIn('email', emails)
      .find(master);
    const byEmail = new Map(existing.map((i) => [i.get('email') as string, i]));

    const result = {
      sent: [] as string[],
      resent: [] as string[],
      skipped: [] as string[],
      failed: [] as string[],
    };
    for (const email of emails) {
      if (alreadyMembers.has(email)) {
        result.skipped.push(email);
        continue;
      }
      const previous = byEmail.get(email);
      if (previous && previous.get('status') === 'accepted') {
        result.skipped.push(email);
        continue;
      }
      const invitation = previous ?? new Parse.Object('Invitation');
      invitation.set({ trip, email, role: input.role, invitedBy: user, locale: input.locale });
      invitation.setACL(new Parse.ACL());
      try {
        await sendInvitation(Parse, deps, invitation, trip, organizerName);
        (previous ? result.resent : result.sent).push(email);
      } catch {
        result.failed.push(email);
      }
    }

    if (trip.get('status') === 'draft' && (result.sent.length || result.resent.length)) {
      trip.set('status', 'planning');
      await trip.save(null, master);
    }
    return result;
  });

  Parse.Cloud.define('listInvitations', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(z.object({ tripId: objectIdSchema }), request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const rows = await new Parse.Query('Invitation')
      .equalTo('trip', trip)
      .include('acceptedBy')
      .descending('createdAt')
      .limit(1000)
      .find(master);
    return rows.map(invitationSummary);
  });

  async function organizerInvitation(user: ParseUser, invitationId: string) {
    const invitation = await new Parse.Query('Invitation')
      .include('trip')
      .get(invitationId, master)
      .catch(() => null);
    if (!invitation) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Invitation not found.');
    const access = await organizerAccess(Parse, (invitation.get('trip') as ParseObject).id!, user);
    // An archived trip takes no new members (security-review-2.md, S37).
    assertWritable(access.trip);
    return { invitation, ...access };
  }

  Parse.Cloud.define('resendInvitation', async (request) => {
    const user = requireUser(Parse, request.user);
    const { invitationId } = parseInput(z.object({ invitationId: objectIdSchema }), request.params);
    const { invitation, trip, member } = await organizerInvitation(user, invitationId);
    if (invitation.get('status') === 'accepted') throw invalid('INVITATION_USED');
    await sendInvitation(
      Parse,
      deps,
      invitation,
      trip,
      (member.get('displayName') as string) ?? '',
    );
    return invitationSummary(invitation);
  });

  Parse.Cloud.define('revokeInvitation', async (request) => {
    const user = requireUser(Parse, request.user);
    const { invitationId } = parseInput(z.object({ invitationId: objectIdSchema }), request.params);
    const { invitation } = await organizerInvitation(user, invitationId);
    if (invitation.get('status') === 'accepted') throw invalid('INVITATION_USED');
    invitation.set('status', 'revoked');
    await invitation.save(null, master);
    return invitationSummary(invitation);
  });

  /**
   * What the invitation page shows before sign-in: the trip's name, dates and
   * theme and who invited you. Never member data, and the invited address only
   * masked: a forwarded link must not give it away (docs/plans/security-review.md,
   * S17). Anyone holding the link may call it; the token is 256 bits of randomness.
   */
  Parse.Cloud.define('getInvitationPreview', async (request) => {
    const { token } = parseInput(z.object({ token: invitationTokenSchema }), request.params);
    const invitation = await findByToken(Parse, token);
    if (!invitation) return { status: 'invalid' as const };
    let status = invitation.get('status') as string;
    if (status === 'sent' && (invitation.get('expiresAt') as Date) < new Date()) {
      status = 'expired';
      invitation.set('status', status);
      await invitation.save(null, master);
    }
    const trip = invitation.get('trip') as ParseObject;
    const invitedBy = invitation.get('invitedBy') as ParseUser | undefined;
    const email = invitation.get('email') as string;
    // The cover is trip content the invitee is being shown anyway; its URL expires within minutes.
    const cover = trip.get('coverImage') as StoredFile | undefined;
    const coverUrl =
      cover && ['sent', 'needs_approval'].includes(status)
        ? await deps.files.signedUrl(cover.key, { expiresAt: urlExpiry() })
        : null;
    return {
      status,
      emailHint: maskEmail(email),
      role: invitation.get('role') as InvitableRole,
      organizerName: (invitedBy?.get('displayName') as string | undefined) ?? null,
      trip: {
        title: trip.get('title') as TranslatableText,
        startDate: (trip.get('startDate') as Date).toISOString(),
        endDate: (trip.get('endDate') as Date).toISOString(),
        timeZone: trip.get('timeZone') as string,
        theme: trip.get('theme') as { id: string; mode?: string },
        emoji: (trip.get('emoji') as string | undefined) ?? null,
        destination: (trip.get('destination') as { name?: string } | undefined)?.name ?? null,
        coverUrl,
        coverColor: cover?.dominant ?? null,
      },
    };
  });

  /**
   * Accepts an invitation as the signed-in user. If the account's email is not
   * the invited one, the invitation waits for an organizer's approval instead
   * of being accepted silently.
   */
  Parse.Cloud.define('acceptInvitation', async (request) => {
    const user = requireUser(Parse, request.user);
    const { token } = parseInput(z.object({ token: invitationTokenSchema }), request.params);
    const invitation = await findByToken(Parse, token);
    if (!invitation) throw invalid('INVITATION_INVALID');
    const trip = await (invitation.get('trip') as ParseObject).fetch(master);
    assertWritable(trip);
    const status = invitation.get('status') as string;
    const acceptedBy = invitation.get('acceptedBy') as ParseUser | undefined;

    if (status === 'accepted' || status === 'needs_approval') {
      if (acceptedBy?.id === user.id) return { status, tripId: trip.id };
      throw invalid('INVITATION_USED');
    }
    if (status !== 'sent')
      throw invalid(status === 'expired' ? 'INVITATION_EXPIRED' : 'INVITATION_INVALID');
    if ((invitation.get('expiresAt') as Date) < new Date()) {
      invitation.set('status', 'expired');
      await invitation.save(null, master);
      throw invalid('INVITATION_EXPIRED');
    }

    const account = await user.fetch(master);
    const accountEmail = ((account.get('email') as string | undefined) ?? '').toLowerCase();
    invitation.set('acceptedBy', account);

    if (accountEmail && accountEmail === invitation.get('email')) {
      await addTripMember(Parse, {
        trip,
        user: account,
        role: invitation.get('role') as InvitableRole,
        rsvp: 'yes',
      });
      invitation.set('status', 'accepted');
      await invitation.save(null, master);
      return { status: 'accepted' as const, tripId: trip.id };
    }

    invitation.set('status', 'needs_approval');
    await invitation.save(null, master);
    const tripTitle = trip.get('title') as TranslatableText;
    const name = (account.get('displayName') as string) || accountEmail || '—';
    await notify(Parse, deps, {
      users: await organizerUsers(Parse, trip),
      trip,
      kind: 'invite_needs_approval',
      payload: { name, trip: tripTitle, tripId: trip.id },
      email: {
        kind: 'needsApproval',
        path: `/trips/${trip.id}/people`,
        params: (locale) => ({ name, trip: pickText(tripTitle, locale) }),
      },
    });
    return { status: 'needs_approval' as const, tripId: null };
  });

  Parse.Cloud.define('approveInvitation', async (request) => {
    const user = requireUser(Parse, request.user);
    const { invitationId, approve } = parseInput(
      z.object({ invitationId: objectIdSchema, approve: z.boolean() }),
      request.params,
    );
    const { invitation, trip } = await organizerInvitation(user, invitationId);
    if (invitation.get('status') !== 'needs_approval') throw invalid('INVITATION_USED');
    const joiner = invitation.get('acceptedBy') as ParseUser;
    if (!approve) {
      invitation.set('status', 'revoked');
      await invitation.save(null, master);
      return invitationSummary(invitation);
    }
    await addTripMember(Parse, {
      trip,
      user: joiner,
      role: invitation.get('role') as InvitableRole,
      rsvp: 'yes',
    });
    invitation.set('status', 'accepted');
    await invitation.save(null, master);
    const tripTitle = trip.get('title') as TranslatableText;
    await notify(Parse, deps, {
      users: [joiner],
      trip,
      kind: 'invite_approved',
      payload: { trip: tripTitle, tripId: trip.id },
      email: {
        kind: 'approved',
        path: `/trips/${trip.id}/welcome`,
        params: (locale) => ({ trip: pickText(tripTitle, locale) }),
      },
    });
    return invitationSummary(invitation);
  });
}
