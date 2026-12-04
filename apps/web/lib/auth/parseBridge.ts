import 'server-only';

/**
 * Turns a verified Keycloak access token into a Parse session
 * (docs/06-architecture.md#authentication-keycloak--parse). Runs only on the
 * Next.js server. Errors are sanitized: the token never appears in an error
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
  try {
    res = await fetch(`${serverUrl()}${path}`, {
      method: 'POST',
      headers: {
        'X-Parse-Application-Id': appId(),
        'Content-Type': 'application/json',
        ...(sessionToken ? { 'X-Parse-Session-Token': sessionToken } : {}),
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

/** Revokes the Parse session. Best effort: a sign-out must not fail because Parse is down. */
export async function parseLogout(sessionToken: string): Promise<void> {
  await parseRequest('/logout', 'logout', {}, sessionToken).catch(() => undefined);
}
