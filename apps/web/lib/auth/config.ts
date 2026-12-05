import 'server-only';

/**
 * Keycloak sign-in is kept for later (an organization's own accounts,
 * passkeys, social login) but is off unless `AUTH_KEYCLOAK=on`: members sign
 * in with a code sent to their email.
 */
export function keycloakEnabled(): boolean {
  return process.env.AUTH_KEYCLOAK === 'on';
}
