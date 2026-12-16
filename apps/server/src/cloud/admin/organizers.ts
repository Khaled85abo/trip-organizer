import { emailSchema } from '@trip-organizer/shared';
import { z } from 'zod';
import { tripStartsOpen } from '../../config';
import { audit, master, requireUser, type ParseUser } from '../context';
import { forbidden, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Who may start trips (docs/plans/security-review.md, S11): organizers that an
 * administrator lists, by email address, and the administrators themselves
 * (ADMIN_EMAILS). Anyone else signs in, joins the trips they are invited to,
 * and is never offered "New trip".
 */
async function emailOf(user: ParseUser): Promise<string> {
  const account = await user.fetch(master);
  return ((account.get('email') as string | undefined) ?? '').toLowerCase();
}

export async function isAdmin(config: CloudDeps['config'], user: ParseUser): Promise<boolean> {
  const email = await emailOf(user);
  return Boolean(email) && config.ADMIN_EMAILS.includes(email);
}

export async function mayStartTrips(
  Parse: ParseSdk,
  config: CloudDeps['config'],
  user: ParseUser,
): Promise<boolean> {
  if (tripStartsOpen(config)) return true;
  const email = await emailOf(user);
  if (!email) return false;
  if (config.ADMIN_EMAILS.includes(email)) return true;
  return Boolean(await new Parse.Query('Organizer').equalTo('email', email).first(master));
}

export function registerOrganizers(Parse: ParseSdk, { config }: CloudDeps) {
  const requireAdmin = async (user: ParseUser) => {
    if (!(await isAdmin(config, user))) throw forbidden('Only administrators can do that.');
  };

  /** What the signed-in user may do beyond their trips: start one, manage organizers. */
  Parse.Cloud.define('myAccess', async (request) => {
    const user = requireUser(Parse, request.user);
    return {
      canStartTrips: await mayStartTrips(Parse, config, user),
      isAdmin: await isAdmin(config, user),
    };
  });

  Parse.Cloud.define('listOrganizers', async (request) => {
    const user = requireUser(Parse, request.user);
    await requireAdmin(user);
    const rows = await new Parse.Query('Organizer')
      .ascending('email')
      .include('addedBy')
      .limit(1000)
      .find(master);
    return {
      admins: config.ADMIN_EMAILS,
      organizers: rows.map((row) => ({
        email: row.get('email') as string,
        addedAt: row.createdAt!.toISOString(),
        addedBy: ((row.get('addedBy') as ParseUser | undefined)?.get('email') as string) ?? null,
      })),
    };
  });

  Parse.Cloud.define('addOrganizers', async (request) => {
    const user = requireUser(Parse, request.user);
    await requireAdmin(user);
    const { emails } = parseInput(
      z.strictObject({ emails: z.array(emailSchema).min(1).max(200) }),
      request.params,
    );
    const unique = [...new Set(emails)];
    const existing = await new Parse.Query('Organizer')
      .containedIn('email', unique)
      .limit(1000)
      .find(master);
    const known = new Set(existing.map((row) => row.get('email') as string));
    const added: string[] = [];
    for (const email of unique.filter((e) => !known.has(e))) {
      const row = new Parse.Object('Organizer');
      row.set({ email, addedBy: user });
      row.setACL(new Parse.ACL());
      // Two admins adding the same address at once: the unique index keeps one.
      if (
        await row.save(null, master).then(
          () => true,
          () => false,
        )
      )
        added.push(email);
    }
    for (const email of added)
      await audit(Parse, {
        actorType: 'admin',
        actor: user.id,
        action: 'organizer.added',
        target: email,
      });
    return { added, already: unique.filter((e) => known.has(e)) };
  });

  Parse.Cloud.define('removeOrganizer', async (request) => {
    const user = requireUser(Parse, request.user);
    await requireAdmin(user);
    const { email } = parseInput(z.strictObject({ email: emailSchema }), request.params);
    const row = await new Parse.Query('Organizer').equalTo('email', email).first(master);
    if (row) {
      await row.destroy(master);
      await audit(Parse, {
        actorType: 'admin',
        actor: user.id,
        action: 'organizer.removed',
        target: email,
      });
    }
    // Their trips stay theirs: they keep organizing them, but start no new ones.
    return { removed: Boolean(row) };
  });
}
