import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';

/**
 * Verifies Keycloak access tokens locally against the realm's JWKS: signature
 * (RS256), issuer, expiry, audience or authorized party, and token type. This
 * follows the checks in the Huge webportal's `authMiddleware.js`, without a
 * userinfo call per login (docs/06-architecture.md#authentication-keycloak--parse).
 */
export interface KeycloakClaims {
  sub: string;
  email?: string;
  emailVerified?: boolean;
  name?: string;
  givenName?: string;
  locale?: string;
}

export interface KeycloakVerifierOptions {
  /** Realm issuer, e.g. `http://localhost:8080/realms/trip-organizer`. */
  issuer: string;
  /** The web client's id. Must appear in `aud` or be the `azp`. */
  clientId: string;
  /** Injected key set (tests). Defaults to the realm's remote JWKS. */
  jwks?: JWTVerifyGetKey;
}

export type KeycloakVerifier = (token: string) => Promise<KeycloakClaims>;

export class KeycloakTokenError extends Error {
  constructor(readonly reason: string) {
    super(`Keycloak token rejected: ${reason}`);
  }
}

export function createKeycloakVerifier(options: KeycloakVerifierOptions): KeycloakVerifier {
  const issuer = options.issuer.replace(/\/$/, '');
  const jwks =
    options.jwks ??
    createRemoteJWKSet(new URL(`${issuer}/protocol/openid-connect/certs`), {
      timeoutDuration: 5_000,
      cooldownDuration: 30_000,
    });

  return async (token) => {
    let payload;
    try {
      ({ payload } = await jwtVerify(token, jwks, {
        issuer,
        algorithms: ['RS256'],
        clockTolerance: 5,
        requiredClaims: ['sub', 'exp', 'iat'],
      }));
    } catch (err) {
      // Never include the token itself in what we throw or log.
      const reason =
        err instanceof errors.JWTExpired
          ? 'expired'
          : err instanceof errors.JWTClaimValidationFailed
            ? `claim ${err.claim}`
            : err instanceof errors.JWSSignatureVerificationFailed
              ? 'signature'
              : 'invalid';
      throw new KeycloakTokenError(reason);
    }

    const aud = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
    if (!aud.includes(options.clientId) && payload.azp !== options.clientId) {
      throw new KeycloakTokenError('audience');
    }
    // Keycloak marks access tokens `Bearer` and ID tokens `ID`. Only access tokens log in.
    if (payload.typ !== undefined && payload.typ !== 'Bearer') {
      throw new KeycloakTokenError('type');
    }
    const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
    return {
      sub: payload.sub!,
      email: str(payload.email)?.toLowerCase(),
      emailVerified: payload.email_verified === true,
      name: str(payload.name),
      givenName: str(payload.given_name),
      locale: str(payload.locale),
    };
  };
}
