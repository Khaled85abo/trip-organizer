import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Company from '@/lib/parse/company';
import type { SongItem } from '@/lib/parse/company';
import en from '@/messages/en.json';
import { Soundtrack, SoundtrackRow } from './Soundtrack';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
const calls = vi.fn<(name: string, params: unknown) => Promise<unknown>>();
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 's' }),
}));
vi.mock('@/lib/parse/cloud', async (original) => {
  const { useMutation } = await import('@tanstack/react-query');
  return {
    ...(await original<object>()),
    cloud: (name: string, params: unknown) => calls(name, params),
    useCloud: (name: string) => useMutation({ mutationFn: (p: unknown) => calls(name, p) }),
  };
});
let songs: SongItem[];
vi.mock('@/lib/parse/company', async (original) => {
  const { useQuery } = await import('@tanstack/react-query');
  const { songsKey } = await original<typeof Company>();
  return {
    songsKey,
    useSongs: (tripId: string) =>
      useQuery({ queryKey: songsKey(tripId), queryFn: () => songs, initialData: () => songs }),
  };
});
let trip: { id: string; status: string; playlist: string | null };
let organizer: boolean;
const timeline = () => ({
  trip,
  me: { memberId: 'me', isOrganizer: organizer },
  roster: [
    { id: 'me', displayName: 'Anna' },
    { id: 'lukas', displayName: 'Lukas' },
  ],
});
vi.mock('@/lib/parse/timeline', async (original) => ({
  ...(await original<object>()),
  useTimeline: () => ({ data: timeline() }),
}));

const song = (id: string, over: Partial<SongItem> = {}): SongItem => ({
  id,
  memberId: 'lukas',
  title: id,
  artist: null,
  note: null,
  hearts: ['lukas'],
  createdAt: '2026-12-29T10:00:00.000Z',
  ...over,
});
const show = (ui: ReactNode) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
const button = (name: string | RegExp) => screen.queryByRole('button', { name });

beforeEach(() => {
  calls.mockReset().mockResolvedValue({});
  trip = { id: 't1', status: 'planning', playlist: null };
  organizer = false;
  songs = [
    song('Waterloo', { artist: 'ABBA', note: 'For the ferry' }),
    song('Mine', { memberId: 'me' }),
  ];
});
afterEach(cleanup);

describe('the soundtrack', () => {
  it('shows each song with who wants it, and a heart that fills at once', async () => {
    show(<Soundtrack tripId="t1" />);
    for (const text of ['Waterloo', 'ABBA', 'For the ferry', 'Lukas'])
      expect(screen.getByText(text)).toBeTruthy();
    const heart = button('Me too: Waterloo, 1 heart')!;
    expect(heart.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(heart);
    await waitFor(() =>
      expect(button('Me too: Waterloo, 2 hearts')?.getAttribute('aria-pressed')).toBe('true'),
    );
    expect(calls).toHaveBeenCalledWith('heartSong', { songId: 'Waterloo', on: true });
    // Only one's own songs can be taken away, and members have no playlist to set.
    expect(button('Remove Waterloo')).toBeNull();
    expect(button('Remove Mine')).toBeTruthy();
    expect(button('Add a shared playlist')).toBeNull();
  });

  it('takes a song typed by hand, five a member at most', async () => {
    show(<Soundtrack tripId="t1" />);
    fireEvent.click(button('Add a song')!);
    fireEvent.change(screen.getByLabelText('Song'), { target: { value: ' Dancing Queen ' } });
    fireEvent.click(button('Add')!);
    await waitFor(() =>
      expect(calls).toHaveBeenCalledWith('addSong', { tripId: 't1', title: 'Dancing Queen' }),
    );
    cleanup();
    songs = [1, 2, 3, 4, 5].map((n) => song(`Song ${n}`, { memberId: 'me' }));
    show(<Soundtrack tripId="t1" />);
    expect(button('Add a song')).toBeNull();
  });

  it('is a memory once the trip is archived', () => {
    trip.status = 'archived';
    organizer = true;
    show(<Soundtrack tripId="t1" />);
    expect((button(/Me too: Waterloo/) as HTMLButtonElement).disabled).toBe(true);
    for (const name of ['Add a song', 'Remove Waterloo', 'Add a shared playlist'])
      expect(button(name)).toBeNull();
  });
});

describe('the playlist', () => {
  it('is saved only when it leads to a music service', async () => {
    organizer = true;
    show(<Soundtrack tripId="t1" />);
    fireEvent.click(button('Add a shared playlist')!);
    const save = () => button('Save') as HTMLButtonElement;
    const field = screen.getByRole('textbox');
    fireEvent.change(field, { target: { value: 'https://example.com/playlist/1' } });
    expect(save().disabled).toBe(true);
    expect(screen.getByText(/not a link to a playlist the app knows/)).toBeTruthy();
    fireEvent.change(field, { target: { value: 'https://open.spotify.com/playlist/1?si=me' } });
    expect(screen.getByText('A playlist on Spotify.')).toBeTruthy();
    fireEvent.click(save());
    await waitFor(() =>
      expect(calls).toHaveBeenCalledWith('savePlaylist', {
        tripId: 't1',
        url: 'https://open.spotify.com/playlist/1',
      }),
    );
  });

  it('opens where the music is, in a page of its own that learns nothing of ours', () => {
    trip.playlist = 'https://open.spotify.com/playlist/1';
    show(<Soundtrack tripId="t1" />);
    const link = screen.getByRole('link', { name: 'Open in Spotify' });
    expect(link.getAttribute('href')).toBe('https://open.spotify.com/playlist/1');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    cleanup();
    // Whatever else is stored there is no link.
    trip.playlist = 'javascript:alert(1)';
    show(<Soundtrack tripId="t1" />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('the row on a journey', () => {
  it('leads there, unless a trip that is over has no music', () => {
    show(<SoundtrackRow timeline={timeline() as never} />);
    expect(screen.getByRole('link').getAttribute('href')).toBe('/trips/t1/soundtrack');
    expect(screen.getByText('2 songs from the group')).toBeTruthy();
    cleanup();
    songs = [];
    show(<SoundtrackRow timeline={timeline() as never} />);
    expect(screen.getByText('What should be playing on the way?')).toBeTruthy();
    cleanup();
    trip.status = 'archived';
    expect(show(<SoundtrackRow timeline={timeline() as never} />).container.innerHTML).toBe('');
  });
});
