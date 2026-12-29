import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import en from '@/messages/en.json';

const clearKeptCopies = vi.fn(async () => {});
vi.mock('@/lib/offline/budget', () => ({
  BUDGET_BYTES: 50 * 1024 * 1024,
  clearKeptCopies: () => clearKeptCopies(),
  storageUsed: async () => ({ used: 12.4 * 1024 * 1024, estimated: true }),
}));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 'r:t', userId: 'u1' }),
}));
vi.stubGlobal('caches', {});

const { OnThisPhone } = await import('./OnThisPhone');

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString();
const trip = (id: string, title: string, start: number, end: number) => ({
  id,
  title: { default: title },
  startDate: day(start),
  endDate: day(end),
  timeZone: 'Europe/Stockholm',
  themeId: 'archipelago',
  mode: 'auto',
  status: 'planning',
  role: 'member',
});

describe('On this phone', () => {
  it('says how much the app takes, for the trips in their window, and clears', async () => {
    const client = new QueryClient();
    client.setQueryData(
      ['trips', 'mine'],
      [
        trip('a', 'Old Damascus days', -1, 3),
        trip('b', 'Old Aleppo days', 1, 5),
        trip('c', 'Next summer', 200, 205),
      ],
    );
    render(
      <QueryClientProvider client={client}>
        <NextIntlClientProvider locale="en" messages={en}>
          <OnThisPhone />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );
    expect(
      await screen.findByText('12.4 MB for Old Damascus days and Old Aleppo days'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(clearKeptCopies).toHaveBeenCalledOnce());
    expect(await screen.findByText(/^Cleared\./)).toBeTruthy();
  });
});
