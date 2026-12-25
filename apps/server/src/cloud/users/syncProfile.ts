import { z } from 'zod';
import { isLanguage } from '@trip-organizer/shared';
import { forbidden, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Copies identity fields from a verified Keycloak access token onto the Parse
 * user right after sign-in. Keycloak stays the source of truth for identity
 * (docs/06-architecture.md#authentication-keycloak--parse). The token is
 * verified again here, so a client cannot set an email it does not own.
 */
export function registerSyncProfile(Parse: ParseSdk, { verify, logger }: CloudDeps) {
  Parse.Cloud.define('syncProfile', async (request) => {
    if (!request.user) throw new Parse.Error(Parse.Error.INVALID_SESSION_TOKEN, 'Sign in first.');
    const { accessToken } = parseInput(
      z.object({ accessToken: z.string().min(1).max(16_384) }),
      request.params,
    );

    let claims;
    try {
      claims = await verify(accessToken);
    } catch (err) {
      logger.warn({ reason: (err as { reason?: string }).reason }, 'syncProfile: token rejected');
      throw forbidden('Your sign-in could not be verified.');
    }

    const user = await new Parse.Query(Parse.User).get(request.user.id!, { useMasterKey: true });
    const linked = (user.get('authData') as { keycloak?: { id?: string } } | undefined)?.keycloak
      ?.id;
    if (linked !== claims.sub) throw forbidden('This sign-in belongs to another account.');

    if (claims.email && claims.emailVerified && user.get('email') !== claims.email) {
      user.set('email', claims.email);
    }
    if (!user.get('displayName') && (claims.name || claims.givenName)) {
      user.set('displayName', claims.name ?? claims.givenName);
    }
    const locale = claims.locale?.split('-')[0];
    if (!user.get('locale') && isLanguage(locale)) {
      user.set('locale', locale);
    }
    if (user.dirtyKeys().length) await user.save(null, { useMasterKey: true });

    return {
      displayName: user.get('displayName') ?? null,
      email: user.get('email') ?? null,
      locale: user.get('locale') ?? null,
    };
  });
}
