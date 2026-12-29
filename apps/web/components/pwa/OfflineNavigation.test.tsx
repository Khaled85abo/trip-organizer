import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let online = true;
const listeners = new Set<() => void>();
const setOnline = (value: boolean) => {
  online = value;
  for (const listener of listeners) listener();
};
vi.mock('@/lib/pwa/connection', async () => {
  const { useSyncExternalStore } = await import('react');
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return { useConnection: () => ({ online: useSyncExternalStore(subscribe, () => online) }) };
});
vi.mock('@/lib/offline/screens', () => ({
  keptScreenPaths: async () => new Set(['/en/trips/t1', '/en/trips/t1/map']),
}));
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const { OfflineNavigation } = await import('./OfflineNavigation');

const realLocation = window.location;
const assign = vi.fn();

/** A link in the page, clicked as a member would; whether the click was taken over. */
function click(href: string, init: MouseEventInit = {}) {
  const link = document.createElement('a');
  link.href = href;
  document.body.append(link);
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init });
  link.dispatchEvent(event);
  link.remove();
  return event.defaultPrevented;
}

const settle = () => act(() => new Promise((done) => setTimeout(done, 0)));

describe('OfflineNavigation', () => {
  beforeEach(() => {
    online = true;
    assign.mockClear();
    refresh.mockClear();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        // Links resolve against jsdom's own address.
        href: `${realLocation.origin}/en/trips/t1`,
        origin: realLocation.origin,
        pathname: '/en/trips/t1',
        assign,
      },
    });
  });
  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
  });

  it('leaves links alone while online', async () => {
    render(<OfflineNavigation />);
    await settle();
    expect(click('/en/trips/t1/map')).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  it('offline, opens a kept screen as a page load, which the worker answers from its copy', async () => {
    render(<OfflineNavigation />);
    act(() => setOnline(false));
    await settle();
    expect(click('/en/trips/t1/map?focus=a1')).toBe(true);
    expect(assign).toHaveBeenCalledWith(`${realLocation.origin}/en/trips/t1/map?focus=a1`);
  });

  it('offline, leaves other links to wait for the connection', async () => {
    render(<OfflineNavigation />);
    act(() => setOnline(false));
    await settle();
    expect(click('/en/trips/t1/chat')).toBe(false);
    expect(click('/en/trips/t1')).toBe(false); // the screen already open
    expect(click('https://example.com/en/trips/t1/map')).toBe(false);
    expect(click('/en/trips/t1/map', { metaKey: true })).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  it('refreshes the server-rendered parts once the connection is back', async () => {
    render(<OfflineNavigation />);
    await settle();
    expect(refresh).not.toHaveBeenCalled();
    act(() => setOnline(false));
    act(() => setOnline(true));
    expect(refresh).toHaveBeenCalledOnce();
    expect(click('/en/trips/t1/map')).toBe(false);
  });

  it('refreshes a page that opened without a connection once it is back', async () => {
    online = false;
    render(<OfflineNavigation />);
    act(() => setOnline(true));
    expect(refresh).toHaveBeenCalledOnce();
  });
});
