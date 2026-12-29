import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoodToKnow as Known } from '@trip-organizer/shared';
import messages from '@/messages/en.json';
import type { Timeline } from '@/lib/parse/timeline';
import { GoodToKnow } from './GoodToKnow';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

let timeline: Timeline;
let known: Known;
vi.mock('@/lib/parse/timeline', async (original) => ({
  ...(await original<object>()),
  useTimeline: () => ({ data: timeline, isPending: false }),
}));
vi.mock('@/lib/parse/prepared', async (original) => ({
  ...(await original<object>()),
  useGoodToKnow: () => ({ data: known }),
}));
const save = vi.hoisted(() => vi.fn());
vi.mock('@/lib/parse/cloud', async (original) => ({
  ...(await original<object>()),
  useCloud: () => ({ mutate: save, isPending: false, error: null }),
}));

const trip = (timeZone: string, startDate: string, endDate: string, isOrganizer = false) =>
  ({
    trip: {
      id: 't1',
      timeZone,
      startDate,
      endDate,
      status: 'active',
      settings: { emergency: { number: '112' } },
    },
    me: { userId: 'u1', isOrganizer },
  }) as unknown as Timeline;

const show = (locale = 'en') =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
        <GoodToKnow tripId="t1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

describe('good to know', () => {
  beforeEach(() => {
    localStorage.clear();
    save.mockClear();
    known = {
      notes: null,
      holidays: [{ date: '2027-02-17', localName: 'عيد', name: 'Test Day' }],
      rates: { date: '2026-12-29', perEuro: { EUR: 1, SEK: 11, TRY: 44 } },
    };
  });
  afterEach(cleanup);

  it('shows Damascus in Ramadan, with its words and a rate the member types', () => {
    // Ramadan 1448 begins on 8 February 2027.
    timeline = trip('Asia/Damascus', '2027-02-14T22:00:00Z', '2027-02-19T21:00:00Z');
    show();
    expect(screen.getByText('Syrian Pound (SYP)')).toBeTruthy();
    expect(screen.getByText('On the right: look left first')).toBeTruthy();
    expect(screen.getByText(/The trip falls in Ramadan/)).toBeTruthy();
    expect(screen.getByText('Test Day')).toBeTruthy();
    expect(screen.getByText('شكرًا!')).toBeTruthy();
    expect(screen.getByText('shukran')).toBeTruthy();
    // Checking the emergency number is for organizers.
    expect(screen.queryByText(/Every trip starts with 112/)).toBeNull();
    // No notes, and a member is not asked for any.
    expect(screen.queryByText('Add your own notes')).toBeNull();

    fireEvent.change(screen.getByLabelText('Your money'), { target: { value: 'SEK' } });
    expect(screen.getByText(/There is no official rate here/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('How many SYP is 1 SEK?'), {
      target: { value: '1200' },
    });
    fireEvent.change(screen.getByLabelText('Amount in Syrian Pound'), {
      target: { value: '60 000' },
    });
    expect(screen.getByText(/SEK\s50\b/)).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('to_money:u1')!)).toEqual({
      home: 'SEK',
      own: { 'SEK>SYP': 1200 },
    });
  });

  it('uses the bank’s rate where there is one, both ways', () => {
    timeline = trip('Europe/Istanbul', '2027-06-01T21:00:00Z', '2027-06-03T21:00:00Z');
    show();
    fireEvent.change(screen.getByLabelText('Your money'), { target: { value: 'SEK' } });
    fireEvent.change(screen.getByLabelText('Amount in Turkish Lira'), { target: { value: '400' } });
    expect(screen.getByText(/SEK\s100\b/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'The other way round' }));
    fireEvent.change(screen.getByLabelText('Amount in Swedish Krona'), { target: { value: '10' } });
    expect(screen.getByText(/TRY\s40\b/)).toBeTruthy();
    expect(screen.getByText(/European Central Bank, December 29/)).toBeTruthy();
    expect(screen.queryByText(/Ramadan/)).toBeNull();
  });

  it('asks organizers to check the emergency number where 112 may not answer', () => {
    timeline = trip('Asia/Damascus', '2027-02-14T22:00:00Z', '2027-02-19T21:00:00Z', true);
    show();
    expect(screen.getByText(/Every trip starts with 112/)).toBeTruthy();
    cleanup();
    timeline = trip('Europe/Stockholm', '2027-02-14T23:00:00Z', '2027-02-19T22:00:00Z', true);
    show();
    expect(screen.queryByText(/Every trip starts with 112/)).toBeNull();
  });

  it('leaves out the words of the reader’s own language, and lets organizers write', () => {
    timeline = trip('Europe/London', '2027-06-01T00:00:00Z', '2027-06-03T00:00:00Z', true);
    show();
    expect(screen.queryByText(/A few words/)).toBeNull();
    expect(screen.getByText('On the left: look right first')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add your own notes' }));
    fireEvent.change(screen.getByLabelText('Your notes for everyone'), {
      target: { value: 'Bring an umbrella' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(save.mock.calls[0]![0]).toEqual({ tripId: 't1', notes: 'Bring an umbrella' });
  });
});
