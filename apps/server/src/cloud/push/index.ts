import {
  localeDirection,
  pushEndpointInputSchema,
  pushSubscriptionInputSchema,
  toLanguage,
} from '@trip-organizer/shared';
import { serverMessages } from '../../i18n/messages';
import { findAll, master, requireUser, type ParseObject, type ParseUser } from '../context';
import { invalid, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';
import { MAX_PHONES, PHONE_KEPT_DAYS, deliverPush, livePhones } from './deliver';
import { vapidKeys } from './keys';
import { pushHostAllowed } from './send';

/**
 * Phones that take notifications (docs/plans/web-push.md, section 3.2).
 *
 * - `pushConfig`: the server's public key, or null when push is off.
 * - `savePushSubscription`: this phone, for the caller's current session; also
 *   each time the app opens, which keeps it known and its time zone current.
 * - `deletePushSubscription`: this phone, turned off.
 * - `testPush`: a test message to this phone only.
 *
 * A phone ends with its session: at sign-out (`afterLogout`), *Sign out on all
 * devices* and the 30-day end (`forgetPhones*`, users/sessions.ts), and before
 * every send (`livePhones`).
 */
export function registerPush(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('pushConfig', async (request) => {
    requireUser(Parse, request.user);
    const keys = await vapidKeys(Parse, deps);
    return { publicKey: keys?.publicKey ?? null };
  });

  Parse.Cloud.define('savePushSubscription', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(pushSubscriptionInputSchema, request.params);
    if (!pushHostAllowed(input.endpoint, deps.config.PUSH_HOSTS)) throw invalid('PUSH_SERVICE');
    if (!(await vapidKeys(Parse, deps))) throw invalid('PUSH_OFF');
    const session = await currentSession(Parse, user);
    const save = async () => {
      // One address, one account: a phone turned on again moves to whoever did it.
      const row =
        (await new Parse.Query('PushSubscription')
          .equalTo('endpoint', input.endpoint)
          .first(master)) ?? new Parse.Object('PushSubscription');
      const now = new Date();
      row.set({
        user,
        session: session.id,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        timeZone: input.timeZone,
        lastSeenAt: now,
        purgeAt: new Date(now.getTime() + PHONE_KEPT_DAYS * 86_400_000),
      });
      row.setACL(new Parse.ACL());
      await row.save(null, master);
    };
    try {
      await save();
    } catch (err) {
      // The same phone saved twice at once: the unique address kept one; update it.
      if ((err as { code?: number }).code !== Parse.Error.DUPLICATE_VALUE) throw err;
      await save();
    }
    // At most MAX_PHONES: the ones unseen longest go.
    const phones = await new Parse.Query('PushSubscription')
      .equalTo('user', user)
      .descending('lastSeenAt')
      .limit(1000)
      .find(master);
    if (phones.length > MAX_PHONES) await Parse.Object.destroyAll(phones.slice(MAX_PHONES), master);
    return { saved: true };
  });

  Parse.Cloud.define('deletePushSubscription', async (request) => {
    const user = requireUser(Parse, request.user);
    const { endpoint } = parseInput(pushEndpointInputSchema, request.params);
    const rows = await new Parse.Query('PushSubscription')
      .equalTo('endpoint', endpoint)
      .equalTo('user', user)
      .find(master);
    if (rows.length) await Parse.Object.destroyAll(rows, master);
    return { deleted: rows.length };
  });

  Parse.Cloud.define('testPush', async (request) => {
    const user = requireUser(Parse, request.user);
    const { endpoint } = parseInput(pushEndpointInputSchema, request.params);
    const phone = ((await livePhones(Parse, [user])).get(user.id!) ?? []).find(
      (p) => p.endpoint === endpoint,
    );
    if (!phone) return { sent: false };
    const locale = toLanguage(user.get('locale'));
    const m = serverMessages[locale].push;
    const [outcome] = await deliverPush(Parse, deps, [
      {
        phones: [phone],
        message: {
          title: m.test.title,
          body: m.test.body,
          url: `/${locale}/profile/notifications`,
          tag: 'test',
          // The member is looking at the app when they ask: show it anyway (D6).
          show: true,
          lang: locale,
          dir: localeDirection(locale),
        },
      },
    ]);
    return { sent: outcome === 'sent' };
  });

  // Signing out on this device ends this device's phone notifications at once.
  Parse.Cloud.afterLogout(async (request) => {
    const sessionId = (request.object as ParseObject | undefined)?.id;
    if (sessionId) await forgetPhonesOfSessions(Parse, [sessionId]);
  });
}

/** The caller's own `_Session`, which a phone's notifications belong to. */
async function currentSession(Parse: ParseSdk, user: ParseUser): Promise<ParseObject> {
  const token = user.getSessionToken();
  const session = token
    ? ((await new Parse.Query(Parse.Session).equalTo('sessionToken', token).first(master)) as
        ParseObject | undefined)
    : undefined;
  if (!session) throw new Parse.Error(Parse.Error.INVALID_SESSION_TOKEN, 'Sign in first.');
  return session;
}

/** Forgets the phones of these sessions (sign-out, the 30-day end). */
export async function forgetPhonesOfSessions(Parse: ParseSdk, sessionIds: string[]) {
  // Parse answers at most 1000 rows (maxLimit): 100 sessions × 10 phones.
  for (let i = 0; i < sessionIds.length; i += 100) {
    const chunk = sessionIds.slice(i, i + 100);
    const rows = await new Parse.Query('PushSubscription')
      .containedIn('session', chunk)
      .limit(chunk.length * MAX_PHONES)
      .find(master);
    if (rows.length) await Parse.Object.destroyAll(rows, master);
  }
}

/** Forgets every phone of a user (*Sign out on all devices*). */
export async function forgetPhonesOfUser(Parse: ParseSdk, user: ParseUser) {
  const rows = await findAll(new Parse.Query('PushSubscription').equalTo('user', user));
  if (rows.length) await Parse.Object.destroyAll(rows, master);
}
