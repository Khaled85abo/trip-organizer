import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as FilesModule from '@/lib/offline/files';
import type * as ScreensModule from '@/lib/offline/screens';

const NOW = new Date('2026-12-25T10:00:00Z');
let online = true;

const trips = [
  // In its window (2 days ahead), with a place.
  { id: 'soon', startDate: '2026-12-27T00:00:00+01:00', endDate: '2026-12-30T00:00:00+01:00' },
  // In its window, no place anywhere: no weather to ask for.
  { id: 'placeless', startDate: '2026-12-24T00:00:00+01:00', endDate: '2026-12-26T00:00:00+01:00' },
  // Outside its window: costs nothing.
  { id: 'spring', startDate: '2027-04-01T00:00:00+01:00', endDate: '2027-04-05T00:00:00+01:00' },
].map((t) => ({ ...t, timeZone: 'Europe/Stockholm', status: 'planning' }));

const fetchMyTrips = vi.fn(async () => trips);
const fetchTimeline = vi.fn(async (tripId: string) => ({
  trip: {
    destinationGeo: tripId === 'soon' ? { lat: 59.3, lng: 18.1 } : null,
    settings: { atHome: tripId === 'soon' },
  },
  me: { role: 'member' },
  activities: [{ location: null }],
}));
const fetchDocuments = vi.fn<(tripId: string, token: string) => Promise<never[]>>(async () => []);
const fetchTripWeather = vi.fn(async () => ({}));
const fetchHome = vi.fn<(tripId: string, token: string) => Promise<object>>(async () => ({}));

const tellWorker = vi.fn<(message: unknown) => Promise<undefined>>(async () => undefined);
const keepFiles = vi.fn(async () => ({ files: 0, bytes: 0 }));
vi.mock('@/lib/offline/files', async (original) => ({
  ...(await original<typeof FilesModule>()),
  keepFiles,
}));
vi.mock('@/lib/files/urls', () => ({ fetchFileUrls: vi.fn() }));
// Sign-out wipes the copy; until the next sign-in nothing may be kept.
let keeping = true;
vi.mock('@/lib/offline/store', () => ({ keepingAllowed: () => keeping }));
vi.mock('next-intl', () => ({ useLocale: () => 'sv' }));
vi.mock('@/lib/offline/screens', async (original) => ({
  ...(await original<typeof ScreensModule>()),
  tellWorker,
}));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 'r:token', userId: 'u1' }),
}));
vi.mock('@/lib/pwa/connection', () => ({ useConnection: () => ({ online }) }));
vi.mock('@/lib/parse/trips', () => ({ myTripsKey: ['trips', 'mine'], fetchMyTrips }));
vi.mock('@/lib/parse/timeline', () => ({
  timelineKey: (id: string) => ['trip', id, 'timeline'],
  fetchTimeline,
}));
vi.mock('@/lib/parse/media', () => ({
  documentsKey: (id: string) => ['trip', id, 'documents'],
  fetchDocuments,
}));
vi.mock('@/lib/parse/atHome', () => ({
  homeKey: (id: string) => ['trip', id, 'home'],
  fetchHome,
}));
vi.mock('@/components/weather/WeatherSceneProvider', () => ({
  tripWeatherKey: (id: string) => ['trip', id, 'weather'],
  fetchTripWeather,
}));

const { KeepAhead } = await import('./KeepAhead');

function show(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  render(
    <QueryClientProvider client={client}>
      <KeepAhead />
    </QueryClientProvider>,
  );
  return client;
}

describe('KeepAhead', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    online = true;
    keeping = true;
    for (const fn of [
      fetchMyTrips,
      fetchTimeline,
      fetchDocuments,
      fetchTripWeather,
      fetchHome,
      tellWorker,
      keepFiles,
    ]) {
      fn.mockClear();
    }
  });
  afterEach(() => vi.useRealTimers());

  it('fetches ahead the timeline, documents and weather of each trip in its window', async () => {
    const client = show();
    await waitFor(() => expect(fetchDocuments).toHaveBeenCalledTimes(2));
    expect(fetchTimeline.mock.calls.map(([id]) => id).sort()).toEqual(['placeless', 'soon']);
    expect(fetchDocuments.mock.calls.map(([id]) => id).sort()).toEqual(['placeless', 'soon']);
    await waitFor(() => expect(fetchTripWeather).toHaveBeenCalledOnce());
    expect(fetchTripWeather).toHaveBeenCalledWith('soon', 'r:token');
    // *I've landed* is tapped without signal; not where the organizers turned it off.
    expect(fetchHome.mock.calls).toEqual([['soon', 'r:token']]);
    // Kept in memory for as long as the app runs, so the kept copy keeps them.
    expect(client.getQueryCache().find({ queryKey: ['trip', 'soon', 'timeline'] })?.gcTime).toBe(
      Infinity,
    );
  });

  it('then tells the worker which screens to keep: the trips in their window, in the language', async () => {
    show();
    await waitFor(() => expect(tellWorker).toHaveBeenCalledOnce());
    const [message] = tellWorker.mock.calls[0] as unknown as [
      { type: string; locale: string; trips: { id: string; screens: string[] }[] },
    ];
    expect(message.type).toBe('keep-screens');
    expect(message.locale).toBe('sv');
    expect(message.trips.map((t) => t.id).sort()).toEqual(['placeless', 'soon']);
    expect(message.trips[0]!.screens).toContain('/map');
  });

  it('does not let everything go for a kept list of trips older than the trip', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    // Fresh enough not to be asked for again on its own, and without a trip in its window.
    client.setQueryData(['trips', 'mine'], [], { updatedAt: NOW.getTime() - 60_000 });
    show(client);
    await waitFor(() => expect(tellWorker).toHaveBeenCalled());
    await new Promise((done) => setTimeout(done, 20));
    const told = tellWorker.mock.calls.map(([m]) => (m as unknown as { trips: unknown[] }).trips);
    expect(told.map((trips) => trips.length)).toEqual([2]);
  });

  it('tells the worker when there really is no trip in its window, but not on a guess', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['trips', 'mine'], [], { updatedAt: NOW.getTime() - 60_000 });
    fetchMyTrips.mockRejectedValueOnce(new Error('No answer'));
    show(client);
    await waitFor(() => expect(fetchMyTrips).toHaveBeenCalledOnce());
    await new Promise((done) => setTimeout(done, 20));
    expect(tellWorker).not.toHaveBeenCalled();
    cleanup();
    fetchMyTrips.mockResolvedValueOnce([]);
    show(client);
    await waitFor(() => expect(tellWorker).toHaveBeenCalledOnce());
    expect(tellWorker.mock.calls[0]![0]).toMatchObject({ trips: [] });
  });

  it('then keeps the files of those trips (none here: no cover, plates or documents)', async () => {
    show();
    await waitFor(() => expect(keepFiles).toHaveBeenCalledOnce());
    expect(keepFiles).toHaveBeenCalledWith([], expect.any(Function));
  });

  it('keeps again when a trip’s documents change (a ticket added on the way)', async () => {
    const client = show();
    await waitFor(() => expect(keepFiles).toHaveBeenCalledOnce());
    // A refetch with the same answer: nothing more to do.
    act(() => client.setQueryData(['trip', 'soon', 'documents'], (d: unknown) => d));
    act(() =>
      client.setQueryData(
        ['trip', 'soon', 'documents'],
        [{ id: 'new', memberId: null, activityId: null, file: { name: 'ticket.pdf' } }],
      ),
    );
    await waitFor(() => expect(keepFiles).toHaveBeenCalledTimes(2), { timeout: 4_000 });
  });

  it('fetches nothing ahead without a connection', async () => {
    online = false;
    show();
    await waitFor(() => expect(fetchMyTrips).toHaveBeenCalled());
    await new Promise((done) => setTimeout(done, 20));
    expect(fetchTimeline).not.toHaveBeenCalled();
    expect(tellWorker).not.toHaveBeenCalled();
    expect(keepFiles).not.toHaveBeenCalled();
  });

  it('keeps nothing once sign-out wiped the copy, even mid-pass', async () => {
    keeping = false;
    show();
    await waitFor(() => expect(fetchTimeline).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });
    expect(tellWorker).not.toHaveBeenCalled();
    expect(keepFiles).not.toHaveBeenCalled();
  });
});
