import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import en from '@/messages/en.json';

vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }), Link: 'a' }));

const { TripListView } = await import('./TripList');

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
