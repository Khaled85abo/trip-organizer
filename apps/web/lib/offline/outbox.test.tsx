import {
  dehydrate,
  hydrate,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { trimForKeeping } from './keep';
import { isOutboxKey } from './outboxRules';

const calls: { fn: string; params: Record<string, unknown> }[] = [];
let answer: (fn: string, params: Record<string, unknown>) => Promise<unknown> = async () => ({});
vi.mock('@/lib/parse/cloud', () => ({
  callServer: (fn: string, params: Record<string, unknown>) => {
    calls.push({ fn, params });
    return answer(fn, params);
  },
}));
vi.mock('@/lib/pwa/connection', () => ({
  isConnectionError: (e: unknown) => (e as Error | undefined)?.message === 'Failed to fetch',
}));

const { setOutboxDefaults, setOutboxSession, useOutbox, useSendOrQueue } = await import('./outbox');

function client() {
  const c = new QueryClient();
  setOutboxDefaults(c);
  return c;
}
const wrap = (c: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={c}>{children}</QueryClientProvider>;
  };

describe('the outbox', () => {
  beforeEach(() => {
    calls.length = 0;
    answer = async () => ({});
    setOutboxSession('r:token');
    onlineManager.setOnline(true);
  });
  afterEach(() => onlineManager.setOnline(true));

  it('sends at once online', async () => {
    const c = client();
    const { result } = renderHook(() => useSendOrQueue(), { wrapper: wrap(c) });
    await expect(
      result.current('completeAction', { actionId: 'a1', value: {} }, 't1'),
    ).resolves.toBe('sent');
    expect(calls).toEqual([{ fn: 'completeAction', params: { actionId: 'a1', value: {} } }]);
  });

  it('queues offline, shows it waiting, and sends in order once back', async () => {
    const c = client();
    const { result } = renderHook(() => ({ send: useSendOrQueue(), box: useOutbox('t1') }), {
      wrapper: wrap(c),
    });
    onlineManager.setOnline(false);
    let outcomes: string[] = [];
    await act(async () => {
      outcomes = await Promise.all([
        result.current.send('saveChoice', { activityId: 's1', value: { slotId: 'x' } }, 't1'),
        result.current.send('completeAction', { actionId: 'a1', value: { answer: 'yes' } }, 't1'),
      ]);
    });
    expect(outcomes).toEqual(['queued', 'queued']);
    expect(calls).toEqual([]);
    await waitFor(() =>
      expect(result.current.box.map((e) => [e.write.target, e.status, e.paused])).toEqual([
        ['s1', 'pending', true],
        ['a1', 'pending', true],
      ]),
    );
    // The first is slow: the second waits for it (one at a time, in order).
    let release!: () => void;
    answer = (fn) =>
      fn === 'saveChoice' ? new Promise((r) => (release = () => r({}))) : Promise.resolve({});
    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(calls.map((x) => x.fn)).toEqual(['saveChoice']));
    release();
    await waitFor(() => expect(calls.map((x) => x.fn)).toEqual(['saveChoice', 'completeAction']));
    await waitFor(() => expect(result.current.box.every((e) => e.status === 'success')).toBe(true));
  });

  it('keeps a refusal on its row, and keeps trying a lost connection', async () => {
    const c = client();
    const { result } = renderHook(() => ({ send: useSendOrQueue(), box: useOutbox('t1') }), {
      wrapper: wrap(c),
    });
    answer = async () => {
      throw Object.assign(new Error('DEADLINE_PASSED'), { code: 142 });
    };
    await act(async () => {
      await expect(
        result.current.send('completeAction', { actionId: 'a1', value: {} }, 't1'),
      ).rejects.toThrow('DEADLINE_PASSED');
    });
    await waitFor(() => expect(result.current.box[0]).toMatchObject({ status: 'error' }));

    let tries = 0;
    answer = async () => {
      tries += 1;
      if (tries < 2) throw new Error('Failed to fetch');
      return {};
    };
    await act(async () => {
      await expect(
        result.current.send('checkMeal', { activityId: 's1', ok: true }, 't1'),
      ).resolves.toBe('sent');
    });
    expect(tries).toBe(2);
  });

  it('survives closing the app: kept with the copy, sent after a restart', async () => {
    const first = client();
    const { result, unmount } = renderHook(() => useSendOrQueue(), { wrapper: wrap(first) });
    onlineManager.setOnline(false);
    await act(async () => {
      await result.current(
        'stampPassport',
        { tripId: 't1', activityId: 's1', source: 'here', at: '2027-06-18T10:00:00Z' },
        't1',
      );
    });
    // What the phone keeps (lib/offline/store.ts): only the outbox's paused writes.
    first.getMutationCache().build(first, { mutationKey: ['other'] });
    const kept = trimForKeeping(
      dehydrate(first, {
        shouldDehydrateMutation: (m) => m.state.isPaused && isOutboxKey(m.options.mutationKey),
      }),
    );
    expect(kept.mutations.map((m) => m.mutationKey)).toEqual([['outbox', 'stampPassport']]);

    // The app closes: the first client is gone.
    unmount();
    first.clear();
    const second = client();
    hydrate(second, JSON.parse(JSON.stringify(kept)));
    onlineManager.setOnline(true);
    await act(async () => {
      await second.resumePausedMutations();
    });
    expect(calls).toEqual([
      {
        fn: 'stampPassport',
        params: { tripId: 't1', activityId: 's1', source: 'here', at: '2027-06-18T10:00:00Z' },
      },
    ]);
  });
});
