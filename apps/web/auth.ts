import NextAuth, { type DefaultSession } from 'next-auth';
import Keycloak from 'next-auth/providers/keycloak';
import { devClientSecret, keycloakLogout } from '@/lib/auth/keycloakLogout';
import { parseLoginWithKeycloak, parseLogout } from '@/lib/auth/parseBridge';

/**
 * Auth.js with Keycloak: a confidential client using the authorization code
 * flow with PKCE and state. The client secret and the code exchange stay on
 * the server (docs/06-architecture.md#authentication-keycloak--parse).
 *
 * The Auth.js session is an encrypted cookie. The Keycloak tokens it holds
 * never reach the browser; only the Parse session token does, because the
 * Parse SDK and LiveQuery need it.
 */
declare module 'next-auth' {
  interface Session {
    parseSessionToken: string;
    user: { id: string } & DefaultSession['user'];
  }
}

const SESSION_SECONDS = 24 * 60 * 60;

function authSecret(): string {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (process.env.NODE_ENV === 'production')
    throw new Error('AUTH_SECRET must be set in production.');
  return 'dev-auth-secret-not-for-production-0123456789';
}

// Lazy initialization: secrets are read (and their absence in production
// refused) per request, not while `next build` evaluates this module.
export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  secret: authSecret(),
  trustHost: true,
  session: { strategy: 'jwt', maxAge: SESSION_SECONDS },
  providers: [
    Keycloak({
      clientId: process.env.KEYCLOAK_CLIENT_ID ?? 'trip-organizer-web',
      clientSecret: process.env.KEYCLOAK_CLIENT_SECRET ?? devClientSecret(),
      issuer: process.env.KEYCLOAK_ISSUER ?? 'http://localhost:8080/realms/trip-organizer',
      checks: ['pkce', 'state'],
      authorization: { params: { scope: 'openid email profile' } },
    }),
  ],
  pages: { signIn: '/sign-in', error: '/sign-in' },
  callbacks: {
    async jwt({ token, account }) {
      if (account?.provider === 'keycloak') {
        if (!account.access_token || !account.providerAccountId)
          throw new Error('Keycloak returned no access token');
        // First sign-in on this device: exchange the Keycloak token for a Parse session.
        const parse = await parseLoginWithKeycloak({
          sub: account.providerAccountId,
          accessToken: account.access_token,
        });
        token.parseSessionToken = parse.sessionToken;
        token.parseUserId = parse.userId;
        token.keycloakRefreshToken = account.refresh_token;
      }
      return token;
    },
    async session({ session, token }) {
      session.parseSessionToken = token.parseSessionToken as string;
      session.user.id = token.parseUserId as string;
      return session;
    },
  },
  events: {
    async signOut(message) {
      const token = 'token' in message ? message.token : null;
      if (typeof token?.parseSessionToken === 'string') await parseLogout(token.parseSessionToken);
      if (typeof token?.keycloakRefreshToken === 'string')
        await keycloakLogout(token.keycloakRefreshToken);
    },
  },
}));
