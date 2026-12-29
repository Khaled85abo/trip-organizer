import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TripBook as Book } from '@trip-organizer/shared';
import messages from '@/messages/en.json';
import type { Timeline } from '@/lib/parse/timeline';
import { TripBook } from './TripBook';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
const picture = vi.hoisted(() => ({ src: 'blob:map', marks: [], credits: '© Streets' }));
vi.mock('@/lib/book/mapPicture', () => ({
  drawMaps: async (
    jobs: { id: string }[],
    _size: unknown,
    _style: unknown,
    on: (id: string, p: object) => void,
  ) => jobs.forEach((j) => on(j.id, picture)),
}));
vi.mock('@/lib/files/urls', () => ({ useFileUrls: () => ({ data: undefined, isPending: false }) }));
vi.mock('@/components/weather/WeatherSceneProvider', () => ({
  useTripWeather: () => ({ data: undefined }),
}));
const step = (id: string, title: string, startAt: string, status = 'planned') => ({
  id,
  type: 'custom',
  title: { default: title },
  startAt,
  endAt: null,
  allDay: false,
  status,
  config: {},
  location: { name: 'Harbour', geo: { lat: 59.28, lng: 18.91 } },
});
const timeline = {
  trip: {
    id: 'trip1',
    title: { default: 'Kick-off' },
    timeZone: 'Europe/Stockholm',
    startDate: '2027-06-17T22:00:00.000Z',
    endDate: '2027-06-18T22:00:00.000Z',
    status: 'wrapped',
    themeId: 'home',
    destination: 'Sandhamn',
    destinationGeo: null,
    cover: null,
    sceneSetId: null,
  },
  me: { memberId: 'me1', isOrganizer: true },
  roster: [
    { id: 'me1', displayName: 'Sara Berg', rsvp: 'yes' },
    { id: 'm2', displayName: 'Jonas Ek', rsvp: 'no' },
  ],
  activities: [
    step('kubb', 'Kubb', '2027-06-18T13:00:00.000Z'),
    step('sail', 'Sailing', '2027-06-18T15:00:00.000Z', 'cancelled'),
  ],
} as unknown as Timeline;
let book: Book;
let organizer = true;
let status = 'wrapped';
const calls = vi.hoisted(() => vi.fn());
vi.mock('@/lib/parse/timeline', async (original) => ({
  ...(await original<object>()),
  useTimeline: () => ({
    data: {
      ...timeline,
      trip: { ...timeline.trip, status },
      me: { ...timeline.me, isOrganizer: organizer },
    },
  }),
}));
const songs = vi.hoisted(() => ({
  list: [] as { id: string; title: string; artist: string | null }[],
}));
vi.mock('@/lib/parse/company', () => ({ useSongs: () => ({ data: songs.list }) }));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 's' }),
}));
vi.mock('@/lib/parse/cloud', async (original) => {
  const { useMutation } = await import('@tanstack/react-query');
  const cloud = async (name: string, params: unknown) => {
    calls(name, params);
    if (name === 'tripBook') return book;
    if (name === 'myDayLines')
      return {
        lines: [{ id: 'l2', day: '2027-06-18', question: 'best', text: 'Mine', named: true }],
      };
    return name === 'tripRoutes' ? { legs: [] } : {};
  };
  return {
    ...(await original<object>()),
    cloud,
    useCloud: (name: string) => useMutation({ mutationFn: (p: unknown) => cloud(name, p) }),
  };
});

const line = (id: string, text: string, over = {}) => ({
  id,
  question: 'best' as const,
  text,
  name: null,
  mine: false,
  out: false,
  ...over,
});
const photo = (id: string, hearts = 0) => ({ id, hearts, caption: null, width: 4, height: 3 });
const show = async (now = '2027-06-20T10:00:00.000Z') => {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <NextIntlClientProvider
        locale="en"
        messages={messages}
        timeZone="Europe/Stockholm"
        now={new Date(now)}
      >
        <TripBook tripId="trip1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  await act(async () => undefined);
  await screen.findByRole('heading', { name: 'Trip book' });
};
const called = (name: string) => calls.mock.calls.find(([n]) => n === name)?.[1];

beforeEach(() => {
  organizer = true;
  status = 'wrapped';
  book = {
    opensAt: '2027-06-19T16:00:00.000Z',
    open: true,
    days: [
      {
        date: '2027-06-18',
        question: 'best',
        lines: [line('l1', 'The ferry', { name: 'Maja' }), line('l2', 'Mine', { mine: true })],
        photos: [photo('p1', 2)],
      },
      { date: '2027-06-19', question: 'laugh', lines: [], photos: [] },
    ],
    photosOut: [],
  };
});
afterEach(() => {
  cleanup();
  calls.mockClear();
});

describe('before the last evening', () => {
  it('says when it opens and shows the member’s own lines, for days so far', async () => {
    book = { ...book, open: false, days: book.days.map((d) => ({ ...d, photos: [] })) };
    await show('2027-06-18T20:00:00.000Z');
    expect(screen.getByText(/The book opens on Saturday, June 19, 2027 at 6:00\sPM/)).toBeTruthy();
    expect(screen.getByText('Mine')).toBeTruthy();
    expect(screen.queryByText('Day 2')).toBeNull();
    expect(screen.queryByRole('button', { name: /PDF/ })).toBeNull();
  });
});

describe('the book', () => {
  it('has the songs of the way, when there were any', async () => {
    await show();
    expect(screen.queryByText('The trip’s soundtrack')).toBeNull();
    cleanup();
    songs.list = [{ id: 's1', title: 'Waterloo', artist: 'ABBA' }];
    await show();
    expect(screen.getByText('Waterloo')).toBeTruthy();
    songs.list = [];
  });

  it('lets organizers leave a photo or a line out, and only while they choose', async () => {
    await show();
    expect(screen.queryByRole('button', { name: 'Leave out' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Choose what is in it' }));
    fireEvent.click(screen.getByRole('button', { name: 'Leave this photo out of the book' }));
    await waitFor(() => expect(called('leaveOutOfBook')).toEqual({ photoId: 'p1', out: true }));
    calls.mockClear();
    fireEvent.click(screen.getAllByRole('button', { name: 'Leave out' })[0]!);
    await waitFor(() => expect(called('leaveOutOfBook')).toEqual({ lineId: 'l1', out: true }));
  });

  it('gives a member no such choice', async () => {
    organizer = false;
    await show();
    expect(screen.queryByRole('button', { name: 'Choose what is in it' })).toBeNull();
  });

  it('puts back what one took out oneself, not what somebody else asked for', async () => {
    book.photosOut = [
      { photoId: 'p8', day: '2027-06-18', by: 'member' },
      { photoId: 'p9', day: '2027-06-18', by: 'me' },
    ];
    await show();
    expect(screen.getByText('Someone asked for this. It stays out.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Put back' }));
    await waitFor(() => expect(called('keepPhotoOut')).toEqual({ photoId: 'p9', out: false }));
  });

  it('keeps an archived trip’s lines as they are, but gives them back', async () => {
    status = 'archived';
    await show();
    expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Take it back' }));
    await waitFor(() => expect(called('deleteDayLine')).toEqual({ lineId: 'l2' }));
  });

  it('prints its pages: the plan without cancelled steps, and the lines that are in', async () => {
    const print = vi.fn();
    window.print = print;
    // The map's picture is in: a print waits for its pictures.
    const loaded = vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
    book.days[0]!.lines.push(line('l3', 'Left out', { out: true }));
    await show();
    const button = screen.getByRole('button', {
      name: 'Print or save as PDF',
    }) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(document.querySelector('.print-sheet')).toBeTruthy());
    await new Promise((r) => setTimeout(r, 500));
    expect(print).not.toHaveBeenCalled();
    loaded.mockReturnValue(true);
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1), { timeout: 3000 });
    loaded.mockRestore();
    const sheet = within(document.querySelector('.print-sheet') as HTMLElement);
    expect(sheet.getByText('Kubb')).toBeTruthy();
    expect(sheet.queryByText('Sailing')).toBeNull();
    expect(sheet.getByText('The ferry')).toBeTruthy();
    expect(sheet.queryByText('Left out')).toBeNull();
    // Only those who came are named.
    expect(sheet.getByText('With Sara')).toBeTruthy();
    act(() => void window.dispatchEvent(new Event('afterprint')));
    await waitFor(() => expect(document.querySelector('.print-sheet')).toBeNull());
  });
});
