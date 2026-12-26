'use client';

import { useEffect } from 'react';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { refreshPush } from '@/lib/pwa/push';

/**
 * Each opening of the app saves this phone's notifications again for the
 * current session (docs/plans/web-push.md, section 3.2): known on the server,
 * its time zone current for quiet hours, renewed if the browser dropped it,
 * and dropped if another account left it.
 */
export function PushRefresh() {
  const session = useParseSession();
  useEffect(() => {
    void refreshPush(session).catch(() => undefined);
  }, [session]);
  return null;
}
