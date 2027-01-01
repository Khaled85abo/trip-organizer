import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DayLine } from '@trip-organizer/shared';
import messages from '@/messages/en.json';
import type { TripInfo } from '@/lib/parse/timeline';
import { DayLineCard } from './DayLineCard';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
const send = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => 'sent'));
vi.mock('@/lib/offline/outbox', () => ({ useOutbox: () => [], useSendOrQueue: () => send }));
let lines: DayLine[];
vi.mock('@/lib/parse/prepared', async (original) => ({
  ...(await original<object>()),
  useMyDayLines: () => ({ data: lines }),
}));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 's' }),
}));

const trip = {
  id: 'trip1',
  startDate: '2027-06-17T22:00:00.000Z',
  endDate: '2027-06-19T22:00:00.000Z',
  timeZone: 'Europe/Stockholm',
  status: 'live',
} as unknown as TripInfo;
const show = async (at: string, over: Partial<TripInfo> = {}) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider
        locale="en"
        messages={messages}
        timeZone="Europe/Stockholm"
        now={new Date(at)}
      >
        <DayLineCard trip={{ ...trip, ...over }} otherwise={<p>Something else</p>} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  await act(async () => undefined);
};
const EVENING = '2027-06-19T17:30:00.000Z';
const box = () => screen.queryByRole('textbox');
const other = () => screen.queryByText('Something else');

beforeEach(() => {
  lines = [];
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  send.mockClear();
});

describe('the evening’s question', () => {
  it('is the only thing to write: what else the place shows comes when it is gone', async () => {
    await show(EVENING);
    expect(box()).toBeTruthy();
    expect(other()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Not today' }));
    expect(box()).toBeNull();
    expect(other()).toBeTruthy();
    cleanup();
    await show('2027-06-19T10:00:00.000Z');
    expect(other()).toBeTruthy();
  });

  it('comes at six, on days of the trip, until it is archived', async () => {
    await show('2027-06-19T15:59:00.000Z');
    expect(box()).toBeNull();
    cleanup();
    await show('2027-06-21T17:30:00.000Z');
    expect(box()).toBeNull();
    cleanup();
    await show(EVENING, { status: 'archived' });
    expect(box()).toBeNull();
    cleanup();
    await show(EVENING);
    expect(screen.getByRole('textbox', { name: 'What made you laugh?' })).toBeTruthy();
  });

  it('is unsigned unless the member wants their name there, and remembers that', async () => {
    await show(EVENING);
    fireEvent.change(box()!, { target: { value: ' The gull ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        'saveDayLine',
        { tripId: 'trip1', day: '2027-06-19', text: 'The gull', named: false },
        'trip1',
      ),
    );
    expect(await screen.findByText(/It is in the trip book/)).toBeTruthy();
    cleanup();
    await show(EVENING);
    expect(screen.queryByRole('switch')).toBeNull();
    fireEvent.change(box()!, { target: { value: 'The bun' } });
    fireEvent.click(screen.getByRole('switch'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(send.mock.calls.at(-1)![1]).toMatchObject({ named: true }));
    cleanup();
    await show('2027-06-20T17:30:00.000Z');
    fireEvent.change(box()!, { target: { value: 'The harbour' } });
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
  });

  it('is put away for the day with one tap, and gone once answered', async () => {
    await show(EVENING);
    fireEvent.click(screen.getByRole('button', { name: 'Not today' }));
    expect(box()).toBeNull();
    cleanup();
    localStorage.clear();
    lines = [{ id: 'l1', day: '2027-06-19', question: 'laugh', text: 'x', named: true }];
    await show(EVENING);
    expect(box()).toBeNull();
  });

  it('says when a line waits for the signal', async () => {
    send.mockResolvedValueOnce('queued');
    await show(EVENING);
    fireEvent.change(box()!, { target: { value: 'The gull' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Kept on this phone/)).toBeTruthy();
  });
});
