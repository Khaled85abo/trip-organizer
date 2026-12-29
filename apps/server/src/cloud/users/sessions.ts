import { findAll, master, requireUser, type ParseObject } from '../context';
import { forgetPhonesOfSessions, forgetPhonesOfUser } from '../push';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Sessions (docs/plans/security-review-2.md, S38). Parse extends a session on
 * every use, so a stolen token lasted as long as it was used, and signing out
 * ended only the session at hand.
 *
 * - `endAllSessions`: signs the caller out everywhere, this device included.
 * - `expireOldSessions` (worker): ends every session older than
 *   SESSION_MAX_DAYS, however much it is used. Signing in again takes a code.
 *
 * Phone notifications end with the session (docs/plans/web-push.md, D5).
 */
export function registerSessions(Parse: ParseSdk) {
  Parse.Cloud.define('endAllSessions', async (request) => {
    const user = requireUser(Parse, request.user);
    const sessions = await findAll(new Parse.Query(Parse.Session).equalTo('user', user));
    await Parse.Object.destroyAll(sessions as ParseObject[], master);
    await forgetPhonesOfUser(Parse, user);
    return { ended: sessions.length };
  });
}

export async function expireOldSessions(Parse: ParseSdk, deps: CloudDeps, now = new Date()) {
  const cutoff = new Date(now.getTime() - deps.config.SESSION_MAX_DAYS * 24 * 3600_000);
  const old = await new Parse.Query(Parse.Session)
    .lessThan('createdAt', cutoff)
    .limit(1000)
    .find(master);
  if (old.length) {
    await Parse.Object.destroyAll(old as ParseObject[], master);
    await forgetPhonesOfSessions(
      Parse,
      old.map((s) => s.id!),
    );
  }
  return old.length;
}
