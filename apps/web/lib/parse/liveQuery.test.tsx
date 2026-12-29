import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLiveInvalidation } from './liveQuery';

const live = vi.hoisted(() => ({
  subscribed: [] as { name: string; on: Record<string, () => void> }[],
  unsubscribed: 0,
}));
vi.mock('@/lib/pwa/connection', () => ({
  connection: () => ({ reached: () => {}, suspect: () => {} }),
}));
vi.mock('./client', () => {
  class LiveQueryClient {
    on() {}
    open() {}
    subscribe(query: string) {
      const subscription = { name: query, on: {} as Record<string, () => void> };
      live.subscribed.push(subscription);
      return { on: (event: string, fn: () => void) => (subscription.on[event] = fn) };
    }
    unsubscribe() {
      live.unsubscribed++;
    }
  }
  return { loadParse: () => Promise.resolve({ LiveQueryClient }) };
});

function Follower({ name }: { name: string }) {
  useLiveInvalidation(() => name as never, 'token', ['trip', 't1', 'timeline'], ['t1', name]);
  return null;
}

describe('live updates', () => {
  let client: QueryClient;
  const show = (names: string[]) => (
    <QueryClientProvider client={client}>
      {names.map((name, i) => (
        <Follower key={i} name={name} />
      ))}
    </QueryClientProvider>
  );
  beforeEach(() => {
    vi.useFakeTimers();
    client = new QueryClient();
    live.subscribed.length = 0;
    live.unsubscribed = 0;
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });
  const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

  it('share one subscription among the components that follow the same query', async () => {
    const view = render(show(['Activity', 'Activity', 'Activity', 'Choice']));
    await settle();
    expect(live.subscribed.map((s) => s.name)).toEqual(['Activity', 'Choice']);

    const refreshed = vi.spyOn(client, 'invalidateQueries');
    live.subscribed[0]!.on.update!();
    expect(refreshed).toHaveBeenCalledTimes(1);
    expect(refreshed).toHaveBeenCalledWith({ queryKey: ['trip', 't1', 'timeline'] });

    // Some leave: the rest are still followed.
    view.rerender(show(['Activity']));
    await settle(5_000);
    expect(live.unsubscribed).toBe(1);
    view.unmount();
    await settle(5_000);
    expect(live.unsubscribed).toBe(2);
  });

  it('carry over to the next screen instead of starting again', async () => {
    const first = render(show(['Activity']));
    await settle();
    first.unmount();
    await settle(200);
    render(show(['Activity']));
    await settle(5_000);
    expect(live.subscribed).toHaveLength(1);
    expect(live.unsubscribed).toBe(0);
  });
});
