import 'server-only';
import { visitorAddress } from '@/lib/parse/server';

/**
 * The Next.js server's calls to Parse for sign-in: a verified Keycloak access
 * token into a Parse session, checking a session from an email code, and the
 * new account's name (docs/06-architecture.md#authentication). Server only. Errors are sanitized: the token never appears in an error
 * or a log line (the lesson from Huge's exchangeToken.js).
 */
const PARSE_TIMEOUT_MS = 10_000;

const serverUrl = () =>
  process.env.PARSE_SERVER_URL ??
  process.env.NEXT_PUBLIC_PARSE_SERVER_URL ??
  'http://localhost:1337/parse';
const appId = () => process.env.NEXT_PUBLIC_PARSE_APP_ID ?? 'trip-organizer';

export class ParseBridgeError extends Error {
  constructor(
    readonly step: 'login' | 'syncProfile' | 'logout',
    readonly status?: number,
    readonly code?: number,
  ) {
    super(`Parse ${step} failed${status ? `: HTTP ${status}` : ''}${code ? ` code ${code}` : ''}`);
  }
}

async function parseRequest(
  path: string,
  step: ParseBridgeError['step'],
  body: unknown,
  sessionToken?: string,
) {
  let res: Response;
  // The visitor's own address, so Parse's per-address limits count them and not
  // the web pod everyone signs in through (docs/plans/security-review-2.md, S39).
  const visitor = await visitorAddress();
  try {
    res = await fetch(`${serverUrl()}${path}`, {
      method: 'POST',
      headers: {
        'X-Parse-Application-Id': appId(),
        'Content-Type': 'application/json',
        ...(sessionToken ? { 'X-Parse-Session-Token': sessionToken } : {}),
        ...(visitor ? { 'X-Forwarded-For': visitor } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(PARSE_TIMEOUT_MS),
      cache: 'no-store',
    });
  } catch {
    throw new ParseBridgeError(step);
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok)
    throw new ParseBridgeError(
      step,
      res.status,
      typeof json.code === 'number' ? json.code : undefined,
    );
  return json;
}

export interface ParseSession {
  sessionToken: string;
  userId: string;
}

export async function parseLoginWithKeycloak({
  sub,
  accessToken,
}: {
  sub: string;
  accessToken: string;
}): Promise<ParseSession> {
  const login = await parseRequest('/users', 'login', {
    authData: { keycloak: { id: sub, access_token: accessToken } },
  });
  const sessionToken = login.sessionToken;
  const userId = login.objectId;
  if (typeof sessionToken !== 'string' || typeof userId !== 'string')
    throw new ParseBridgeError('login');
  await parseRequest('/functions/syncProfile', 'syncProfile', { accessToken }, sessionToken);
  return { sessionToken, userId };
}

/**
 * The user a Parse session belongs to, or null when the session is not valid.
 * Checks a session the browser got from `signInWithCode` before it becomes
 * the app's cookie.
 */
export async function parseMe(
  sessionToken: string,
): Promise<{ objectId: string; email?: string; displayName?: string } | null> {
  const visitor = await visitorAddress();
  try {
    const res = await fetch(`${serverUrl()}/users/me`, {
      headers: {
        'X-Parse-Application-Id': appId(),
        'X-Parse-Session-Token': sessionToken,
        ...(visitor ? { 'X-Forwarded-For': visitor } : {}),
      },
      signal: AbortSignal.timeout(PARSE_TIMEOUT_MS),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const me = (await res.json()) as Record<string, unknown>;
    if (typeof me.objectId !== 'string') return null;
    return {
      objectId: me.objectId,
      ...(typeof me.email === 'string' ? { email: me.email } : {}),
      ...(typeof me.displayName === 'string' && me.displayName
        ? { displayName: me.displayName }
        : {}),
    };
  } catch {
    return null;
  }
}

/** Saves the signed-in user's name on their own record (a new account has none). */
export async function parseSetDisplayName(
  sessionToken: string,
  userId: string,
  displayName: string,
): Promise<boolean> {
  const visitor = await visitorAddress();
  try {
    const res = await fetch(`${serverUrl()}/users/${encodeURIComponent(userId)}`, {
      method: 'PUT',
      headers: {
        'X-Parse-Application-Id': appId(),
        'X-Parse-Session-Token': sessionToken,
        'Content-Type': 'application/json',
        ...(visitor ? { 'X-Forwarded-For': visitor } : {}),
      },
      body: JSON.stringify({ displayName }),
      signal: AbortSignal.timeout(PARSE_TIMEOUT_MS),
      cache: 'no-store',
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Revokes the Parse session. Best effort: a sign-out must not fail because Parse is down. */
export async function parseLogout(sessionToken: string): Promise<void> {
  await parseRequest('/logout', 'logout', {}, sessionToken).catch(() => undefined);
}
