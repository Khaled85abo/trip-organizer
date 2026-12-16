import { isIP } from 'node:net';
import { devSignInInputSchema } from '@trip-organizer/shared';
import { devSignInEnabled } from '../../config';
import { parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';
import { createUser, findUser, loginAs } from './signInCode';

/**
 * Development sign-in (docs/06-architecture.md#development-sign-in): while no
 * email service delivers sign-in codes, a developer signs in as any address
 * without one. The account is found or created exactly as `signInWithCode`
 * does, so everything after sign-in behaves as in production.
 *
 * The function only exists when `DEV_SIGN_IN` allows (on by default in
 * development, never in production), and it answers only this machine:
 * anyone else on the network who reaches the development server gets the
 * same refusal as for a function that does not exist.
 */
export function registerDevSignIn(Parse: ParseSdk, { config, logger }: CloudDeps) {
  if (!devSignInEnabled(config)) return;
  logger.warn('Development sign-in is on: any address signs in without a code from this machine');

  Parse.Cloud.define('devSignIn', async (request) => {
    // A tunnel (ngrok, cloudflared) or a local HTTPS proxy for phones reaches the
    // server over loopback too, for anyone on the internet: it says so in a
    // forwarding header (docs/plans/security-review.md, S12).
    if (!isLoopback(request.ip) || viaProxy(request.headers))
      throw new Parse.Error(Parse.Error.SCRIPT_FAILED, 'Invalid function: "devSignIn"');
    const { email, locale } = parseInput(devSignInInputSchema, request.params);
    const user = (await findUser(Parse, email)) ?? (await createUser(Parse, email, locale));
    const sessionToken = await loginAs(Parse, user.id!);
    logger.warn({ userId: user.id }, 'Signed in without a code (development)');
    return {
      sessionToken,
      userId: user.id,
      displayName: (user.get('displayName') as string | undefined) || null,
    };
  });
}

const FORWARDING_HEADERS = [
  'x-forwarded-for',
  'forwarded',
  'x-real-ip',
  'x-forwarded-host',
  'cf-connecting-ip',
  'true-client-ip',
];

/** Whether a request was passed on by a proxy, whatever address it came from. */
export function viaProxy(headers: Record<string, unknown> | undefined): boolean {
  return FORWARDING_HEADERS.some((name) => headers?.[name] !== undefined);
}

/** 127.0.0.0/8, ::1, and IPv4 loopback written as IPv6 (::ffff:127.x.x.x). */
export function isLoopback(ip: string | undefined | null): boolean {
  if (!ip) return false;
  const address = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (isIP(address) === 4) return address.split('.')[0] === '127';
  return isIP(address) === 6 && /^(0{0,4}:){7}0{0,3}1$|^::1$/.test(address);
}
