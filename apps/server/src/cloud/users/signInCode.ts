import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import {
  requestSignInCodeInputSchema,
  SIGN_IN_CODE_LENGTH,
  SIGN_IN_CODE_MAX_ATTEMPTS,
  SIGN_IN_CODE_TTL_MINUTES,
  SIGN_IN_CODES_PER_DAY,
  SIGN_IN_CODES_PER_HOUR,
  signInWithCodeInputSchema,
} from '@trip-organizer/shared';
import { renderEmail } from '../../email/templates';
import { master, type ParseObject, type ParseUser } from '../context';
import { invalid, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Sign-in with a code sent by email (docs/06-architecture.md#authentication).
 *
 * `requestSignInCode` emails a 6-digit code; `signInWithCode` checks it and
 * returns a Parse session for the account with that address, creating the
 * account on first sign-in (as Keycloak's self-registration with a verified
 * email did). Both answer the same for every address, so nobody can learn
 * from them who has an account.
 *
 * Guessing is bounded per address, whatever the caller's IP: a code works
 * for 10 minutes and survives 5 wrong guesses, only the latest code works,
 * and an address receives at most 5 codes an hour and 10 a day. Addresses
 * and codes are stored as HMACs keyed with a server secret.
 */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function signInCodeKey(config: CloudDeps['config']): Buffer {
  return createHmac('sha256', config.PARSE_MASTER_KEY)
    .update('trip-organizer/sign-in-code')
    .digest();
}

export function registerSignInCode(Parse: ParseSdk, { config, mailer, logger }: CloudDeps) {
  const key = signInCodeKey(config);
  const dev = config.NODE_ENV === 'development';
  const perHour = config.SIGN_IN_CODES_PER_HOUR ?? (dev ? 100 : SIGN_IN_CODES_PER_HOUR);
  const perDay = config.SIGN_IN_CODES_PER_DAY ?? (dev ? 1000 : SIGN_IN_CODES_PER_DAY);
  const totalPerHour = config.SIGN_IN_CODES_TOTAL_PER_HOUR ?? (dev ? 100_000 : 1000);
  const emailHash = (email: string) =>
    createHmac('sha256', key).update(`email:${email}`).digest('hex');
  const codeHash = (hashedEmail: string, code: string) =>
    createHmac('sha256', key).update(`code:${hashedEmail}:${code}`).digest();

  const business = (code: 'CODE_INVALID' | 'CODE_EXPIRED' | 'TOO_MANY_CODES') => invalid(code);

  Parse.Cloud.define('requestSignInCode', async (request) => {
    const { email, locale } = parseInput(requestSignInCodeInputSchema, request.params);
    const hashed = emailHash(email);
    const now = Date.now();

    const recent = await new Parse.Query('SignInCode')
      .equalTo('emailHash', hashed)
      .greaterThan('createdAt', new Date(now - DAY))
      .descending('createdAt')
      .limit(perDay + 1)
      .find(master);
    const lastHour = recent.filter((r) => r.createdAt!.getTime() > now - HOUR).length;
    if (recent.length >= perDay || lastHour >= perHour) throw business('TOO_MANY_CODES');
    // Every code purges a day after it is made, so this counts the last hour's (S39).
    const installationHour = await new Parse.Query('SignInCode')
      .greaterThan('purgeAt', new Date(now + DAY - HOUR))
      .count(master);
    if (installationHour >= totalPerHour) {
      logger.warn({ installationHour }, 'Sign-in codes: the hourly budget is used up');
      throw business('TOO_MANY_CODES');
    }

    const code = randomInt(0, 10 ** SIGN_IN_CODE_LENGTH)
      .toString()
      .padStart(SIGN_IN_CODE_LENGTH, '0');
    const row = new Parse.Object('SignInCode');
    row.set({
      emailHash: hashed,
      codeHash: codeHash(hashed, code).toString('hex'),
      expiresAt: new Date(now + SIGN_IN_CODE_TTL_MINUTES * MINUTE),
      purgeAt: new Date(now + DAY),
      attempts: 0,
    });
    await row.save(null, master);

    try {
      await mailer.send(
        renderEmail({
          kind: 'signInCode',
          to: email,
          locale,
          code,
          params: { minutes: String(SIGN_IN_CODE_TTL_MINUTES) },
        }),
      );
    } catch {
      // The code was never delivered: it must not count against the address.
      await row.destroy(master).catch(() => undefined);
      throw new Parse.Error(Parse.Error.INTERNAL_SERVER_ERROR, 'The email could not be sent.');
    }
    return { sent: true };
  });

  Parse.Cloud.define('signInWithCode', async (request) => {
    const { email, code, locale } = parseInput(signInWithCodeInputSchema, request.params);
    const hashed = emailHash(email);

    // Only the latest code counts: asking for a new one retires the old.
    const latest = await new Parse.Query('SignInCode')
      .equalTo('emailHash', hashed)
      .descending('createdAt')
      .first(master);
    if (!latest) throw business('CODE_INVALID');
    if ((latest.get('expiresAt') as Date).getTime() < Date.now()) throw business('CODE_EXPIRED');

    // Count the guess before checking it: `increment` is atomic and the save
    // returns the new count, so parallel guesses cannot slip past the limit.
    latest.increment('attempts');
    await latest.save(null, master);
    if ((latest.get('attempts') as number) > SIGN_IN_CODE_MAX_ATTEMPTS)
      throw business('CODE_EXPIRED');

    const expected = Buffer.from(latest.get('codeHash') as string, 'hex');
    if (!timingSafeEqual(expected, codeHash(hashed, code))) throw business('CODE_INVALID');

    // Used once: the delete fails for the second of two parallel correct guesses.
    try {
      await latest.destroy(master);
    } catch {
      throw business('CODE_INVALID');
    }

    const user = (await findUser(Parse, email)) ?? (await createUser(Parse, email, locale));
    const sessionToken = await loginAs(Parse, user.id!);
    logger.info({ userId: user.id }, 'Signed in with an email code');
    return {
      sessionToken,
      userId: user.id,
      displayName: (user.get('displayName') as string | undefined) || null,
    };
  });
}

export async function findUser(Parse: ParseSdk, email: string): Promise<ParseUser | undefined> {
  return new Parse.Query(Parse.User).equalTo('email', email).first(master);
}

/**
 * A new account for a verified address. Parse wants a username and password
 * for an account without `authData`: both are random, and the password is
 * never used, because the REST route allow-list refuses password sign-in.
 */
export async function createUser(
  Parse: ParseSdk,
  email: string,
  locale?: string,
): Promise<ParseUser> {
  const user = new Parse.User();
  user.set({
    username: `u_${randomBytes(12).toString('hex')}`,
    password: randomBytes(32).toString('base64url'),
    email,
    ...(locale ? { locale } : {}),
  });
  try {
    await user.save(null, master);
  } catch (err) {
    // Two first sign-ins at once: the address is unique, so use the account that won.
    const existing = await findUser(Parse, email);
    if (existing) return existing;
    throw err;
  }
  // A sign-up opens a session of its own, which nobody holds: close it.
  const orphans = await new Parse.Query(Parse.Session).equalTo('user', user).find(master);
  await Parse.Object.destroyAll(orphans as ParseObject[], master);
  return user;
}

/** A session for a user, through Parse's master-key-only `/loginAs` route. */
export async function loginAs(Parse: ParseSdk, userId: string): Promise<string> {
  const rest = Parse.CoreManager.getRESTController();
  const res = (await rest.request('POST', 'loginAs', { userId }, { useMasterKey: true })) as {
    sessionToken?: unknown;
  };
  if (typeof res?.sessionToken !== 'string')
    throw new Parse.Error(Parse.Error.INTERNAL_SERVER_ERROR, 'Sign-in failed.');
  return res.sessionToken;
}
