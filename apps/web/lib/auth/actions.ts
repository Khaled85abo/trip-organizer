'use server';

import { displayNameSchema } from '@trip-organizer/shared';
import { AuthError } from 'next-auth';
import { auth, signIn, signOut } from '@/auth';
import { keycloakEnabled } from '@/lib/auth/config';
import { parseSetDisplayName } from '@/lib/auth/parseBridge';
import { parseFunction } from '@/lib/parse/server';

/**
 * Makes the Parse session the browser got for an email code the app's
 * session cookie. Auth.js checks the token with Parse first (`parse-session`).
 */
export async function startSession(sessionToken: string): Promise<{ error: string | null }> {
  if (typeof sessionToken !== 'string' || sessionToken.length > 128) return { error: 'GENERIC' };
  try {
    await signIn('parse-session', { sessionToken, redirect: false });
    return { error: null };
  } catch (err) {
    if (err instanceof AuthError) return { error: 'GENERIC' };
    throw err;
  }
}

/** A new account's name: what organizers and fellow members will see. */
export async function saveMyName(name: string): Promise<{ error: string | null }> {
  const parsed = displayNameSchema.safeParse(name);
  if (!parsed.success) return { error: 'INVALID' };
  const session = await auth();
  if (!session?.parseSessionToken || !session.user?.id) return { error: 'SESSION_EXPIRED' };
  const ok = await parseSetDisplayName(session.parseSessionToken, session.user.id, parsed.data);
  return { error: ok ? null : 'GENERIC' };
}

/** Kept for later; refused unless `AUTH_KEYCLOAK=on`. */
export async function signInWithKeycloak(redirectTo: string) {
  if (!keycloakEnabled()) return;
  await signIn('keycloak', { redirectTo: safeRedirect(redirectTo) });
}

/**
 * Signs out: this device, or, when the form asks for `everywhere`, every device,
 * by ending all of the account's sessions first (docs/plans/security-review-2.md, S38).
 */
export async function endSession(locale: string, formData?: FormData) {
  if (formData?.get('everywhere') === '1') {
    const session = await auth();
    if (session?.parseSessionToken) {
      await parseFunction('endAllSessions', {}, session.parseSessionToken);
    }
  }
  await signOut({ redirectTo: `/${encodeURIComponent(locale)}` });
}

/** Only same-site paths: never an open redirect. */
function safeRedirect(path: string): string {
  return path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\') ? path : '/';
}
