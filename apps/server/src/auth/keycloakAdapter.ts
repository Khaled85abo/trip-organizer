import Parse from 'parse/node';
import type { KeycloakVerifier } from './keycloakVerifier';

/**
 * Custom Parse auth adapter for `authData.keycloak = { id, access_token }`
 * (ADR-0002). It replaces Parse's built-in Keycloak adapter so verification is
 * local (JWKS) and the issuer and audience checks are explicit.
 *
 * Only `{ id }` is stored: the access token is checked and then dropped, so
 * no bearer token ever lands in the database.
 */
/**
 * Keycloak off (AUTH_KEYCLOAK): every token is refused. Leaving the provider
 * out would not do: Parse would fall back to its own built-in Keycloak adapter.
 */
export function disabledKeycloakAdapter() {
  return {
    validateAppId: () => Promise.resolve(),
    validateAuthData: () =>
      Promise.reject(new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Keycloak sign-in is off.')),
  };
}

export function keycloakAuthAdapter(verify: KeycloakVerifier) {
  const invalid = () =>
    new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Keycloak auth is invalid for this user.');

  return {
    validateAppId() {
      return Promise.resolve();
    },
    async validateAuthData(authData: { id?: unknown; access_token?: unknown }) {
      if (typeof authData?.id !== 'string' || typeof authData.access_token !== 'string') {
        throw invalid();
      }
      let sub: string;
      try {
        ({ sub } = await verify(authData.access_token));
      } catch {
        throw invalid();
      }
      if (sub !== authData.id) throw invalid();
      return { save: { id: sub } };
    },
  };
}
