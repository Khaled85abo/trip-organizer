import NextAuth, { type DefaultSession } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Keycloak from 'next-auth/providers/keycloak';
import { keycloakEnabled } from '@/lib/auth/config';
import { devClientSecret, keycloakLogout } from '@/lib/auth/keycloakLogout';
import { parseLoginWithKeycloak, parseLogout, parseMe } from '@/lib/auth/parseBridge';

/**
 * Auth.js holds the app's session: an encrypted cookie with the Parse session
 * token in it (docs/06-architecture.md#authentication).
 *
 * Members sign in with a code sent to their email. The browser asks Parse for
 * the code and trades it for a Parse session (`signInWithCode`); the
 * `parse-session` provider then checks that session with Parse before it
 * becomes the cookie, so it grants nothing a valid Parse session does not.
 *
 * Keycloak (a confidential client with PKCE and state, the secret and code
 * exchange on the server) stays available behind `AUTH_KEYCLOAK=on`. Its
 * tokens never reach the browser.
 */
declare module 'next-auth' {
  interface Session {
    parseSessionToken: string;
    user: { id: string } & DefaultSession['user'];
  }
  interface User {
    parseSessionToken?: string;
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
    Credentials({
      id: 'parse-session',
      name: 'Email code',
      credentials: { sessionToken: {} },
      async authorize(credentials) {
        const token = credentials?.sessionToken;
        if (typeof token !== 'string' || !/^r:[A-Za-z0-9]{16,64}$/.test(token)) return null;
        const me = await parseMe(token);
        if (!me) return null;
        return {
          id: me.objectId,
          email: me.email ?? null,
          name: me.displayName ?? null,
          parseSessionToken: token,
        };
      },
    }),
    ...(keycloakEnabled()
      ? [
          Keycloak({
            clientId: process.env.KEYCLOAK_CLIENT_ID ?? 'trip-organizer-web',
            clientSecret: process.env.KEYCLOAK_CLIENT_SECRET ?? devClientSecret(),
            issuer: process.env.KEYCLOAK_ISSUER ?? 'http://localhost:8080/realms/trip-organizer',
            checks: ['pkce', 'state'],
            authorization: { params: { scope: 'openid email profile' } },
          }),
        ]
      : []),
  ],
  pages: { signIn: '/sign-in', error: '/sign-in' },
  callbacks: {
    async jwt({ token, account, user }) {
      if (account?.provider === 'parse-session' && user?.parseSessionToken) {
        token.parseSessionToken = user.parseSessionToken;
        token.parseUserId = user.id;
      }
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
