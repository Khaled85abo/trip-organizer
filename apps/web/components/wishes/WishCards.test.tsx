import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WISH_HAND, type TripWishes } from '@trip-organizer/shared';
import { readLocal } from '@/lib/storage/local';
import en from '@/messages/en.json';
import { WishCards } from './WishCards';
import { WishOffer } from './WishOffer';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 's' }),
}));
/** A small server: one's own hearts on top of the group's. */
let mine: string[];
const group: Record<string, number> = { sauna: 2, kayaking: 1 };
const calls = vi.fn<(name: string, params: Record<string, unknown>) => void>();
vi.mock('@/lib/parse/cloud', async (original) => ({
  ...(await original<object>()),
  cloud: (name: string, params: { kind: string; on: boolean }) => {
    calls(name, params);
    if (name === 'saveWish')
      mine = params.on ? [...mine, params.kind] : mine.filter((k) => k !== params.kind);
    const hearts = { ...group };
    for (const k of mine) hearts[k] = (hearts[k] ?? 0) + 1;
    return Promise.resolve({ hearts, mine: [...mine], people: 3 } as TripWishes);
  },
}));
const trip = {
  id: 'trip1',
  status: 'planning',
  startDate: '2027-06-17T22:00:00.000Z',
  endDate: '2027-06-20T21:59:59.000Z',
  timeZone: 'Europe/Stockholm',
  destinationGeo: { lat: 59, lng: 18 },
};
let ends: string;
vi.mock('@/lib/parse/timeline', async (original) => ({
  ...(await original<object>()),
  useTimeline: () => ({
    data: {
      trip: { ...trip, endDate: ends },
      me: { memberId: 'anna', displayName: 'Anna' },
      activities: [
        { id: 'a', type: 'ticketed', title: { default: 'Sauna' }, config: {}, art: 'sauna' },
      ],
    },
  }),
}));

const show = (ui: ReactNode) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <NextIntlClientProvider
        locale="en"
        messages={en}
        timeZone="UTC"
        now={new Date('2027-05-01T10:00:00Z')}
      >
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
const yes = () => screen.getByRole('button', { name: en.wishes.yes });
const no = () => screen.getByRole('button', { name: en.wishes.no });

beforeEach(() => {
  localStorage.clear();
  calls.mockClear();
  mine = [];
  ends = trip.endDate;
});
afterEach(cleanup);

describe('wish cards', () => {
  it('sends hearts alone, and keeps what was passed on this phone', async () => {
    show(<WishCards tripId="trip1" />);
    await screen.findByText(en.wishes.intro);
    // Nothing about the others until one's own cards are played.
    expect(screen.queryByText(en.wishes.group)).toBeNull();

    fireEvent.click(yes());
    fireEvent.click(no());
    fireEvent.keyDown(yes(), { key: 'ArrowRight' });
    for (let i = 3; i < WISH_HAND; i++) fireEvent.click(no());

    await screen.findByText(en.wishes.done);
    const saved = calls.mock.calls.filter(([name]) => name === 'saveWish');
    expect(saved).toHaveLength(2);
    expect(saved.every(([, p]) => p.on === true)).toBe(true);
    expect(JSON.parse(readLocal('to_wishes:trip1')!)).toHaveLength(WISH_HAND - 2);

    // Then what the group loved, as counts, and what made it into the plan.
    const favourites = screen.getByRole('region', { name: en.wishes.group });
    expect(within(favourites).getByText('Sauna')).toBeTruthy();
    expect(within(favourites).getByText(en.wishes.inPlan)).toBeTruthy();
    expect(within(favourites).getAllByText(/hearts? from the group/).length).toBeGreaterThan(1);
  });

  it('takes the last answer back', async () => {
    show(<WishCards tripId="trip1" />);
    await screen.findByText(en.wishes.intro);
    const undo = screen.getByRole<HTMLButtonElement>('button', { name: en.wishes.undo });
    expect(undo.disabled).toBe(true);
    fireEvent.click(yes());
    fireEvent.click(undo);
    await waitFor(() => expect(mine).toEqual([]));
    expect(calls.mock.calls.filter(([n]) => n === 'saveWish').map(([, p]) => p.on)).toEqual([
      true,
      false,
    ]);
    fireEvent.click(no());
    fireEvent.click(undo);
    expect(JSON.parse(readLocal('to_wishes:trip1')!)).toEqual([]);
  });

  it('is answered with a swipe: right for a heart, a nudge for nothing', async () => {
    const { container } = show(<WishCards tripId="trip1" />);
    await screen.findByText(en.wishes.intro);
    const card = () => [...container.querySelectorAll<HTMLElement>('.wish-card')].at(-1)!;
    HTMLElement.prototype.setPointerCapture = () => undefined;
    const swipe = (to: number) => {
      const el = card();
      const at = (clientX: number) => ({ clientX, button: 0, isPrimary: true, pointerId: 1 });
      fireEvent.pointerDown(el, at(100));
      fireEvent.pointerMove(el, at(100 + to));
      fireEvent.pointerUp(el, at(100 + to));
    };
    swipe(12);
    expect(calls.mock.calls.filter(([n]) => n === 'saveWish')).toHaveLength(0);
    swipe(140);
    await waitFor(() => expect(mine).toHaveLength(1));
  });

  it('shows who comes back their hearts first, and closes with the trip', async () => {
    mine = ['zoo'];
    const { unmount } = show(<WishCards tripId="trip1" />);
    fireEvent.click(await screen.findByRole('button', { name: /Take back the heart for Zoo/ }));
    await waitFor(() => expect(mine).toEqual([]));
    unmount();

    mine = ['zoo'];
    ends = '2027-04-01T00:00:00.000Z';
    show(<WishCards tripId="trip1" />);
    await screen.findByText(en.wishes.closed);
    expect(screen.queryByRole('button', { name: /Take back/ })).toBeNull();
  });
});

describe('the invitation', () => {
  it('is made once, before the trip, to who has not answered', async () => {
    const { unmount } = show(<WishOffer trip={trip as never} />);
    fireEvent.click(await screen.findByRole('button', { name: en.wishes.offerLater }));
    await waitFor(() => expect(screen.queryByText(en.wishes.offerTitle)).toBeNull());
    unmount();

    localStorage.clear();
    calls.mockClear();
    show(<WishOffer trip={{ ...trip, startDate: '2027-04-30T10:00:00Z' } as never} />);
    expect(screen.queryByText(en.wishes.offerTitle)).toBeNull();
    // A trip under way does not even ask the server.
    expect(calls).not.toHaveBeenCalled();
  });
});
