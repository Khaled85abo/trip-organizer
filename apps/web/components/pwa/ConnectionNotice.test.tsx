import { act, fireEvent, render, screen } from '@testing-library/react';
import { MotionGlobalConfig } from 'motion/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConnectionState } from '@/lib/pwa/connection';
import en from '@/messages/en.json';

// A connection the test switches, in place of the browser's and the server's.
let state: ConnectionState = { online: true, checking: false, updatedAt: null };
const listeners = new Set<() => void>();
const check = vi.fn(async () => true);
function setConnection(next: Partial<ConnectionState>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}
vi.mock('@/lib/pwa/connection', async () => {
  const { useSyncExternalStore } = await import('react');
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    connection: () => ({ check }),
    useConnection: () => useSyncExternalStore(subscribe, () => state),
  };
});

vi.mock('next/offline', () => ({ useOffline: () => false }));
// Changes made offline that wait (the outbox, docs/plans/offline.md step 6).
let waiting = 0;
vi.mock('@/lib/offline/outbox', () => ({ useOutboxCount: () => waiting }));

const { ConnectionNotice } = await import('./ConnectionNotice');

const NOW = new Date('2026-12-25T10:00:00Z');

const show = () =>
  render(
    <NextIntlClientProvider locale="en" messages={en} now={NOW} timeZone="Europe/Stockholm">
      <ConnectionNotice />
    </NextIntlClientProvider>,
  );

describe('ConnectionNotice', () => {
  beforeEach(() => {
    // Every timer, animation frames too, so the notice's exits finish as time is moved on.
    vi.useFakeTimers();
    MotionGlobalConfig.skipAnimations = true;
    state = { online: true, checking: false, updatedAt: null };
    check.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('shows nothing while online, but keeps its announcer in the page', () => {
    show();
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('says at once that the connection is lost, what stays and how old it is', () => {
    show();
    act(() => setConnection({ online: false, updatedAt: NOW.getTime() - 5 * 60_000 }));
    const status = screen.getByRole('status');
    expect(status.textContent).toContain("You're offline");
    expect(status.textContent).toContain("What's on screen stays here.");
    expect(status.textContent).toContain('Updated 5 minutes ago');
  });

  it('leaves out the age of what loaded a moment ago (never "in 2 seconds")', () => {
    show();
    act(() => setConnection({ online: false, updatedAt: NOW.getTime() + 2_000 }));
    expect(screen.getByRole('status').textContent).not.toContain('Updated');
    act(() => setConnection({ updatedAt: NOW.getTime() - 30_000 }));
    expect(screen.getByRole('status').textContent).not.toContain('Updated');
  });

  it('leaves out the age when the server never answered', () => {
    show();
    act(() => setConnection({ online: false, updatedAt: null }));
    expect(screen.getByRole('status').textContent).not.toContain('Updated');
  });

  it('checks again on Try again, and says it is checking', () => {
    show();
    act(() => setConnection({ online: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(check).toHaveBeenCalledOnce();
    act(() => setConnection({ checking: true }));
    expect(screen.getByRole('button', { name: 'Checking…' })).toHaveProperty('disabled', true);
  });

  it('folds into a small pill that stays, and unfolds again', async () => {
    show();
    act(() => setConnection({ online: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Make smaller' }));
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    const pill = screen.getByRole('button', { name: /Offline/ });
    expect(pill.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText("What's on screen stays here.", { exact: false })).toBeNull();
    fireEvent.click(pill);
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(screen.getByRole('status').textContent).toContain("You're offline");
  });

  it('says briefly that the connection is back, then goes', async () => {
    show();
    act(() => setConnection({ online: false }));
    act(() => setConnection({ online: true, updatedAt: null }));
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(screen.getByRole('status').textContent).toContain("You're back online");
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(screen.getByRole('status').textContent).not.toContain("You're back online");
  });

  it('opens in full again the next time the connection is lost', async () => {
    show();
    act(() => setConnection({ online: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Make smaller' }));
    act(() => setConnection({ online: true }));
    await act(() => vi.advanceTimersByTimeAsync(6_000));
    act(() => setConnection({ online: false }));
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(screen.getByRole('button', { name: 'Make smaller' })).toBeTruthy();
  });

  it('says how many changes wait to be sent', async () => {
    waiting = 2;
    setConnection({ online: false });
    show();
    expect(screen.getByText('2 changes wait to be sent.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Make smaller' }));
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(screen.getByText('2 waiting')).toBeTruthy();
    waiting = 0;
  });
});
