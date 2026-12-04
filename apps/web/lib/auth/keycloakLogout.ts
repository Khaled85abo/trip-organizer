import 'server-only';

/**
 * Ends the Keycloak SSO session from the server with the refresh token, so a
 * sign-out in the app also signs out of Keycloak. Best effort, sanitized.
 */
export async function keycloakLogout(refreshToken: string): Promise<void> {
  const issuer = process.env.KEYCLOAK_ISSUER ?? 'http://localhost:8080/realms/trip-organizer';
  const body = new URLSearchParams({
    client_id: process.env.KEYCLOAK_CLIENT_ID ?? 'trip-organizer-web',
    client_secret: process.env.KEYCLOAK_CLIENT_SECRET ?? devClientSecret(),
    refresh_token: refreshToken,
  });
  await fetch(`${issuer}/protocol/openid-connect/logout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
}

export function devClientSecret(): string {
  if (process.env.NODE_ENV === 'production')
    throw new Error('KEYCLOAK_CLIENT_SECRET must be set in production.');
  return 'dev-web-client-secret-not-for-production';
}
