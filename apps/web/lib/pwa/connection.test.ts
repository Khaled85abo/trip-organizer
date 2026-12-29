import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createConnectionMonitor, isConnectionError } from './connection';

/** A monitor whose browser signal and server answers the test decides. */
function setup({ browser = true, answers = [] as boolean[] } = {}) {
  let browserOnline = browser;
  const probe = vi.fn(async () => answers.shift() ?? true);
  const monitor = createConnectionMonitor({
    probe,
    browserOnline: () => browserOnline,
    retryMs: [1_000, 5_000],
    suspectEveryMs: 2_000,
  });
  const changes = vi.fn();
  monitor.subscribe(changes);
  return {
    monitor,
    probe,
    changes,
    setBrowser: (online: boolean) => {
      browserOnline = online;
    },
  };
}

/** Lets a check's promise settle. */
const settle = () => vi.advanceTimersByTimeAsync(0);

describe('createConnectionMonitor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T10:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('starts with the browser’s own idea', () => {
    expect(setup().monitor.get()).toEqual({ online: true, checking: false, updatedAt: null });
    expect(setup({ browser: false }).monitor.get().online).toBe(false);
  });

  it('stays online when a failed request turns out to be passing (the server answers)', async () => {
    const { monitor, probe } = setup({ answers: [true] });
    monitor.suspect();
    expect(monitor.get().checking).toBe(true);
    await settle();
    expect(probe).toHaveBeenCalledOnce();
    expect(monitor.get()).toMatchObject({ online: true, checking: false });
  });

  it('goes offline when the server does not answer, and says how old what is shown is', async () => {
    const { monitor, changes } = setup({ answers: [false] });
    monitor.reached();
    const reachedAt = Date.now();
    vi.setSystemTime(reachedAt + 60_000);
    monitor.suspect();
    await settle();
    expect(monitor.get()).toEqual({ online: false, checking: false, updatedAt: reachedAt });
    expect(changes).toHaveBeenCalled();
  });

  it('checks a burst of failures once', async () => {
    const { monitor, probe } = setup({ answers: [true, true] });
    monitor.suspect();
    monitor.suspect();
    await settle();
    monitor.suspect();
    await settle();
    expect(probe).toHaveBeenCalledOnce();
    vi.setSystemTime(Date.now() + 2_000);
    monitor.suspect();
    await settle();
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it('keeps checking while offline, less often, and comes back when the server answers', async () => {
    const { monitor, probe } = setup({ answers: [false, false, false, true] });
    monitor.suspect();
    await settle();
    expect(monitor.get().online).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(probe).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(probe).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(probe).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(probe).toHaveBeenCalledTimes(4);
    expect(monitor.get()).toEqual({ online: true, checking: false, updatedAt: null });
    // Back online: no more checks.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(probe).toHaveBeenCalledTimes(4);
  });

  it('does not check while the browser has no network at all', async () => {
    const { monitor, probe, setBrowser } = setup();
    setBrowser(false);
    await expect(monitor.check()).resolves.toBe(false);
    expect(monitor.get().online).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(probe).not.toHaveBeenCalled();
  });

  it('comes back as soon as any request is answered', async () => {
    const { monitor } = setup({ answers: [false] });
    monitor.suspect();
    await settle();
    expect(monitor.get().online).toBe(false);
    monitor.reached();
    expect(monitor.get()).toEqual({ online: true, checking: false, updatedAt: null });
  });

  it('follows the browser’s offline and online events', async () => {
    const { monitor, probe, setBrowser } = setup({ answers: [true] });
    const stop = monitor.start();
    setBrowser(false);
    window.dispatchEvent(new Event('offline'));
    expect(monitor.get().online).toBe(false);
    expect(probe).not.toHaveBeenCalled();
    setBrowser(true);
    window.dispatchEvent(new Event('online'));
    await settle();
    // A network is not yet a connection: it is confirmed with the server first.
    expect(probe).toHaveBeenCalledOnce();
    expect(monitor.get().online).toBe(true);
    stop();
    window.dispatchEvent(new Event('offline'));
    expect(monitor.get().online).toBe(true);
  });

  it('gives the kept copy’s age when the app opens without a connection', () => {
    const { monitor } = setup({ browser: false });
    monitor.knownAt(null);
    expect(monitor.get().updatedAt).toBeNull();
    monitor.knownAt(5_000);
    expect(monitor.get()).toEqual({ online: false, checking: false, updatedAt: 5_000 });
    // An older copy says nothing newer; and kept data is no sign of a connection.
    monitor.knownAt(2_000);
    expect(monitor.get()).toEqual({ online: false, checking: false, updatedAt: 5_000 });
  });

  it('uses the kept copy’s age for a connection lost later, unless a newer answer came', async () => {
    const { monitor } = setup({ answers: [false] });
    monitor.knownAt(5_000);
    monitor.suspect();
    await settle();
    expect(monitor.get().updatedAt).toBe(5_000);

    const fresh = setup({ answers: [false] });
    fresh.monitor.reached();
    fresh.monitor.knownAt(5_000);
    fresh.monitor.suspect();
    await settle();
    expect(fresh.monitor.get().updatedAt).toBe(Date.now());
  });

  it('a probe that throws counts as no answer', async () => {
    const monitor = createConnectionMonitor({
      probe: () => Promise.reject(new Error('boom')),
      browserOnline: () => true,
    });
    await expect(monitor.check()).resolves.toBe(false);
    expect(monitor.get().online).toBe(false);
  });
});

describe('isConnectionError', () => {
  it('knows Parse’s connection failure and fetch’s own in each browser', () => {
    expect(isConnectionError({ code: 100, message: 'XMLHttpRequest failed' })).toBe(true);
    expect(isConnectionError(new TypeError('Failed to fetch'))).toBe(true);
    // Parse SDK 8 on fetch: the TypeError wrapped in a ParseError without a code.
    const wrapped = Object.assign(new Error('Failed to fetch'), { code: undefined });
    expect(isConnectionError(wrapped)).toBe(true);
    expect(isConnectionError(new TypeError('Load failed'))).toBe(true);
    expect(
      isConnectionError(new TypeError('NetworkError when attempting to fetch resource.')),
    ).toBe(true);
  });

  it('leaves refusals and bugs alone', () => {
    expect(isConnectionError({ code: 209, message: 'Invalid session token' })).toBe(false);
    expect(isConnectionError({ code: 142, message: 'DEADLINE_PASSED' })).toBe(false);
    expect(isConnectionError(new TypeError('x is undefined'))).toBe(false);
    expect(isConnectionError(null)).toBe(false);
  });
});
