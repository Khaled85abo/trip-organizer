'use client';

import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useInstallState } from './install';
import { readPushState, sendTestPush, turnOffPush, turnOnPush, type PushState } from './push';

/** This phone's state for the signed-in account; null until the browser has told. */
export function usePushState(): [PushState | null, (state: PushState) => void] {
  const session = useParseSession();
  const install = useInstallState();
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => {
    let live = true;
    void readPushState(session.userId, install)
      .then((s) => live && setState(s))
      .catch(() => live && setState('unsupported'));
    return () => {
      live = false;
    };
  }, [session.userId, install]);
  return [state, setState];
}

/** Turning this phone's notifications on and off (docs/plans/web-push.md, D4). */
export function usePhoneNotifications() {
  const session = useParseSession();
  const [state, setState] = usePushState();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Whether the server has a key at all: without one the switch is hidden.
  const server = useQuery({
    queryKey: ['pushConfig'],
    queryFn: () => cloud<{ publicKey: string | null }>('pushConfig', {}, session.sessionToken),
    staleTime: Infinity,
    enabled: state === 'off' || state === 'on' || state === 'install-first',
  });

  const run = useCallback(
    async (work: () => Promise<PushState | void>) => {
      setBusy(true);
      setError(null);
      try {
        const next = await work();
        if (next) setState(next);
      } catch (err) {
        setError(errorKey(err));
      } finally {
        setBusy(false);
      }
    },
    [setState],
  );

  return {
    state,
    /** Null while asking the server. */
    available: server.data ? Boolean(server.data.publicKey) : server.isError ? true : null,
    busy,
    error,
    turnOn: () => run(() => turnOnPush(session)),
    turnOff: () =>
      run(async () => {
        await turnOffPush(session);
        return 'off';
      }),
    test: () => sendTestPush(session),
  };
}
