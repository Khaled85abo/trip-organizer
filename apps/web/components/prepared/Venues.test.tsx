import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VenueAskRow, VenueRequestRow } from '@trip-organizer/shared';
import messages from '@/messages/en.json';
import type { Timeline } from '@/lib/parse/timeline';
import { Venues } from './Venues';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const soon = new Date(Date.now() + 20 * 86_400_000);
soon.setUTCHours(10, 0, 0, 0);
const timeline = {
  trip: {
    id: 't1',
    title: { default: 'Kick-off' },
    timeZone: 'Europe/Stockholm',
    startDate: soon.toISOString(),
    endDate: soon.toISOString(),
    status: 'planning',
    settings: {},
  },
  me: { memberId: 'm1', isOrganizer: true },
  activities: [
    { id: 'boat', type: 'transport', title: { default: 'Boat' }, startAt: soon.toISOString() },
    { id: 'lunch', type: 'meal', title: { default: 'Lunch' }, startAt: soon.toISOString() },
  ],
  roster: [{ rsvp: 'yes' }, { rsvp: 'pending' }, { rsvp: 'no' }],
} as unknown as Timeline;
let rows: VenueRequestRow[] = [];
const calls = vi.hoisted(() => vi.fn());
vi.mock('@/lib/parse/timeline', async (original) => ({
  ...(await original<object>()),
  useTimeline: () => ({ data: timeline }),
}));
vi.mock('@/lib/parse/prepared', async (original) => ({
  ...(await original<object>()),
  useVenueRequests: () => ({ data: rows, error: null }),
}));
vi.mock('@/lib/parse/cloud', async (original) => ({
  ...(await original<object>()),
  useCloud: (name: string) => ({
    mutate: (params: unknown) => calls(name, params),
    reset: () => {},
    isPending: false,
    error: null,
  }),
}));

const ask = (id: string, part: Partial<VenueAskRow>): VenueAskRow => ({
  id,
  name: id,
  email: `${id}@venue.test`,
  locale: 'sv',
  emailed: true,
  openedAt: null,
  answeredAt: null,
  answer: null,
  suits: null,
  ...part,
});
const request = (part: Partial<VenueRequestRow> = {}): VenueRequestRow => ({
  id: 'r1',
  activityId: 'lunch',
  title: 'Lunch by the harbour',
  startAt: soon.toISOString(),
  people: 24,
  budget: { amount: 250, currency: 'SEK' },
  wishes: '',
  withNeeds: true,
  state: 'open',
  chosenAskId: null,
  closesAt: new Date(soon.getTime() + 7 * 86_400_000).toISOString(),
  withNeedsCount: 3,
  asks: [
    ask('Quiet', {}),
    ask('Full', { answer: { can: false, courses: [], message: 'Sorry' } }),
    ask('Dear', {
      answer: { can: true, price: { amount: 300, currency: 'SEK' }, courses: [], message: '' },
    }),
    ask('Cheap', {
      suits: 2,
      answer: {
        can: true,
        price: { amount: 230, currency: 'SEK' },
        message: '',
        courses: [
          {
            id: 'c',
            title: { default: 'Main' },
            dishes: [
              { id: 'd', name: { default: 'Soup' }, allergens: ['celery'], diets: ['vegan'] },
            ],
          },
        ],
      },
    }),
  ],
  ...part,
});

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        <Venues tripId="t1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

describe('asking several venues', () => {
  beforeEach(() => {
    calls.mockClear();
    rows = [];
  });
  afterEach(cleanup);

  it('starts from the next meal and sends once every row is whole', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Ask venues' }));
    const dialog = screen.getByRole('dialog');
    const field = (name: string | RegExp, i = 0) =>
      within(dialog).getAllByLabelText(name)[i] as HTMLInputElement;
    expect(field('What it is').value).toBe('Lunch');
    // Who said no does not count.
    expect(field('How many people').value).toBe('2');
    const send = () => within(dialog).getByRole('button', { name: /^Send/ }) as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    fireEvent.change(field('Name'), { target: { value: 'Sjökrogen' } });
    expect(send().disabled).toBe(true);
    fireEvent.change(field('Email'), { target: { value: 'kitchen@sjokrogen.test' } });
    fireEvent.change(field(/At most, each/), { target: { value: '250' } });
    expect(send().textContent).toContain('Send to 1 venue');
    fireEvent.click(send());
    expect(calls).toHaveBeenCalledWith(
      'askVenues',
      expect.objectContaining({
        tripId: 't1',
        activityId: 'lunch',
        title: 'Lunch',
        startAt: soon.toISOString(),
        people: 2,
        budget: { amount: 250, currency: 'SEK' },
        withNeeds: true,
        venues: [{ name: 'Sjökrogen', email: 'kitchen@sjokrogen.test', locale: 'sv' }],
      }),
    );
  });

  it('puts the answers side by side: the best price first, the noes last', () => {
    rows = [request()];
    show();
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Cheap',
      'Dear',
      'Quiet',
      'Full',
    ]);
    expect(screen.getByText('The menu suits 2 of 3 with needs')).toBeTruthy();
    expect(screen.getByText(/5,520/)).toBeTruthy();
    expect(screen.getByText('Vegan · Contains Celery')).toBeTruthy();
    // A no cannot be chosen.
    expect(screen.getAllByRole('button', { name: 'Choose this one' })).toHaveLength(3);
  });

  it('says what choosing does before it is done', () => {
    rows = [request()];
    show();
    fireEvent.click(screen.getAllByRole('button', { name: 'Choose this one' })[0]!);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Choose Cheap?')).toBeTruthy();
    expect(within(dialog).getByText(/Their menu replaces the one in Lunch/)).toBeTruthy();
    expect(calls).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choose this one' }));
    expect(calls).toHaveBeenCalledWith('chooseVenue', { askId: 'Cheap' });
  });

  it('shows what was decided, and nothing left to choose', () => {
    rows = [request({ state: 'chosen', chosenAskId: 'Dear' })];
    show();
    expect(screen.getAllByRole('heading', { level: 4 })[0]!.textContent).toBe('Dear');
    expect(screen.getByText('Chosen')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Choose this one' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open partners' })).toBeTruthy();
  });
});
