'use client';

import { publicEnv } from '@/lib/env';
import type { ParseSession } from './ParseSessionProvider';

/**
 * Saves fields of the signed-in member's own `_User` record: language,
 * notification settings (docs/plans/web-push.md). Through `users/<id>`, the
 * route the server allows; the SDK's `user.save()` goes to `classes/_User/<id>`,
 * which the route allow-list refuses (parseOptions.ts `clientRoutes`), so such
 * saves never arrived. The server's `_User` guard still decides what may change.
 */
export async function saveMyAccount(
  session: ParseSession,
  fields: Record<string, unknown>,
): Promise<void> {
  const res = await fetch(
    `${publicEnv.parseServerUrl}/users/${encodeURIComponent(session.userId)}`,
    {
      method: 'PUT',
      headers: {
        'X-Parse-Application-Id': publicEnv.parseAppId,
        'X-Parse-Session-Token': session.sessionToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(fields),
    },
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { code?: number; error?: string };
    throw Object.assign(new Error(body.error ?? `Saving failed (${res.status})`), {
      code: body.code,
    });
  }
}
