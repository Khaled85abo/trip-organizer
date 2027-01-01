import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetKeptData, keptPersister } from '@/lib/offline/store';
import { INVALID_SESSION_TOKEN } from '@/lib/parse/client';
import en from '@/messages/en.json';

const replace = vi.fn();
const router = { replace };
vi.mock('@/i18n/navigation', () => ({ useRouter: () => router, Link: 'a' }));
vi.mock('@/lib/parse/trips', () => ({
  useMyTrips: () => ({
    data: [],
    error: { code: INVALID_SESSION_TOKEN },
    isPending: false,
    refetch: vi.fn(),
  }),
}));

const { TripList, TripListView } = await import('./TripList');

const renderList = (props: Parameters<typeof TripListView>[0]) =>
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <TripListView {...props} />
    </NextIntlClientProvider>,
  );

describe('TripListView', () => {
  it('explains the empty list', () => {
    renderList({ trips: [], loading: false, failed: false });
    expect(screen.getByRole('heading', { name: 'No trips yet' })).toBeTruthy();
    expect(screen.getByText('When someone invites you to a trip, it appears here.')).toBeTruthy();
  });

  it('announces loading without a spinner', () => {
    renderList({ trips: undefined, loading: true, failed: false });
    expect(
      screen.getByRole('status', { name: 'Loading your trips' }).getAttribute('aria-busy'),
    ).toBe('true');
  });

  it('offers a retry when loading fails', () => {
    renderList({ trips: undefined, loading: false, failed: true });
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('TripList, when its session is gone', () => {
  const open = () =>
    render(
      <NextIntlClientProvider locale="en" messages={en}>
        <TripList view="upcoming" />
      </NextIntlClientProvider>,
    );

  beforeEach(() => {
    replace.mockClear();
    // A signed-in page has opened.
    keptPersister('user1');
  });

  it('asks to sign in again when it expired', () => {
    open();
    expect(replace).toHaveBeenCalledWith('/sign-in?expired=1');
  });

  it('waits for the start page when the member just signed out', () => {
    void forgetKeptData();
    open();
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole('status', { name: 'Loading your trips' })).toBeTruthy();
  });
});
