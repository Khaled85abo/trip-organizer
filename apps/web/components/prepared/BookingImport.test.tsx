import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '@/messages/en.json';
import { booking, momentOf } from '@/lib/bookings/types';
import { inputFrom } from '@/components/plan/ActivityEditor';
import type { Timeline } from '@/lib/parse/timeline';
import { alreadyPlanned, draftOf } from './bookingDrafts';
import { BookingImport } from './BookingImport';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
const zone = 'Europe/Stockholm';
const timeline = {
  trip: {
    id: 'trip1',
    title: { default: 'Kick-off' },
    timeZone: zone,
    startDate: '2027-06-17T22:00:00.000Z',
    endDate: '2027-06-19T22:00:00.000Z',
    status: 'planning',
  },
  me: { memberId: 'me1', isOrganizer: true },
  actions: [],
  activities: [
    {
      id: 'dinner',
      type: 'meal',
      title: { default: 'Dinner in town' },
      startAt: '2027-06-18T17:15:00.000Z',
      status: 'planned',
      config: {},
    },
  ],
} as unknown as Timeline;
const calls = vi.hoisted(() => vi.fn());
vi.mock('@/lib/parse/timeline', async (original) => ({
  ...(await original<object>()),
  useTimeline: () => ({ data: timeline }),
}));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 's' }),
}));
vi.mock('@/lib/parse/cloud', async (original) => ({
  ...(await original<object>()),
  cloud: async (name: string, params: { title: unknown }) => {
    calls(name, params);
    return name === 'saveActivity'
      ? { activityId: `new-${calls.mock.calls.length}` }
      : { documentId: 'd' };
  },
}));
const upload = vi.hoisted(() =>
  vi.fn(async (_file: File, _options: object) => ({ uploadId: 'u1' })),
);
vi.mock('@/lib/files/upload', () => ({ uploadFile: upload }));

const page = (items: unknown[]) =>
  `<script type="application/ld+json">${JSON.stringify(items)}</script>`;
const night = {
  '@type': 'TrainReservation',
  reservationNumber: 'SJ7X2',
  reservationFor: {
    '@type': 'TrainTrip',
    trainNumber: 'SJ 93',
    departureStation: { name: 'Stockholm C' },
    departureTime: '2027-06-18T21:10:00+02:00',
    arrivalStation: { name: 'Narvik' },
    arrivalTime: '2027-06-19T12:40:00+02:00',
  },
};
const table = {
  '@type': 'FoodEstablishmentReservation',
  startTime: '2027-06-18T19:30:00+02:00',
  reservationFor: { '@type': 'Restaurant', name: 'Krogen' },
};
const concert = {
  '@type': 'EventReservation',
  reservationNumber: 'E9',
  reservationFor: { '@type': 'Event', name: 'Midsummer', startDate: '2027-07-19T19:00+02:00' },
};

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        <BookingImport tripId="trip1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
const drop = async (...files: File[]) => {
  await act(async () => {
    fireEvent.change(screen.getByLabelText('Choose files', { selector: 'input' }), {
      target: { files },
    });
  });
  await waitFor(() => expect(screen.queryByText('Reading…')).toBeNull());
};
const html = (name: string, items: unknown[]) =>
  new File([page(items)], name, { type: 'text/html' });
const card = (title: string) =>
  screen.getByRole('heading', { level: 4, name: title }).closest('li')!;
const click = async (inside: HTMLElement, name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(within(inside).getByRole('button', { name }));
  });
};
const sent = (name: string) =>
  calls.mock.calls.filter((c) => c[0] === name).map((c) => c[1] as Record<string, unknown>);

describe('importing bookings', () => {
  beforeEach(() => {
    calls.mockClear();
    upload.mockClear();
  });
  afterEach(cleanup);

  it('shows what it found in order, says what to look at, and sends nothing', async () => {
    show();
    await drop(html('a.html', [concert, night, table]), new File(['x'], 'mail.msg'));
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Krogen',
      'Train to Narvik',
      'Midsummer',
    ]);
    expect(within(card('Krogen')).getByText(/in the plan already: Dinner in town/)).toBeTruthy();
    expect(within(card('Midsummer')).getByText('Outside the trip’s days.')).toBeTruthy();
    expect(within(card('Train to Narvik')).getByText('Reference: SJ7X2')).toBeTruthy();
    expect(screen.getByText('mail.msg: the app cannot read this kind of file.')).toBeTruthy();
    // The same file again adds nothing.
    await drop(html('b.html', [night]));
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(3);
    expect(calls).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it('adds a night train that arrives the next day, its reference out of members’ sight', async () => {
    show();
    await drop(html('a.html', [night]));
    await click(card('Train to Narvik'), 'Add to the plan');
    expect(sent('saveActivity')[0]).toMatchObject({
      type: 'transport',
      title: { default: 'Train to Narvik' },
      startAt: '2027-06-18T19:10:00.000Z',
      endAt: '2027-06-19T10:40:00.000Z',
      config: { mode: 'train', vehicle: 'SJ 93', from: { name: 'Stockholm C' } },
    });
    expect(JSON.stringify(sent('saveActivity')[0])).not.toContain('SJ7X2');
    expect(sent('saveDocument')).toEqual([
      {
        tripId: 'trip1',
        memberId: 'me1',
        activityId: 'new-1',
        kind: 'voucher',
        title: 'Booking: Train to Narvik',
        qrPayload: 'SJ7X2',
      },
    ]);
    expect(within(card('Train to Narvik')).getByText('Added')).toBeTruthy();
  });

  it('puts the reference into the step when the organizer wants everyone to see it', async () => {
    show();
    await drop(html('a.html', [night]));
    fireEvent.click(screen.getByRole('switch', { name: 'Show booking references to everyone' }));
    await click(card('Train to Narvik'), 'Add to the plan');
    expect(sent('saveActivity')[0]).toMatchObject({ config: { bookingRef: 'SJ7X2' } });
    expect(sent('saveDocument')).toEqual([]);
  });

  it('adds all that are neither planned already nor cancelled, and only once', async () => {
    show();
    const off = {
      ...table,
      startTime: '2027-06-19T12:00:00+02:00',
      reservationStatus: 'http://schema.org/ReservationCancelled',
    };
    await drop(html('a.html', [night, table, concert, off]));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add all (2)' }));
    });
    expect(sent('saveActivity').map((a) => (a.title as { default: string }).default)).toEqual([
      'Train to Narvik',
      'Midsummer',
    ]);
    expect(screen.queryByRole('button', { name: /^Add all/ })).toBeNull();
  });

  it('takes the organizer’s word for what something is', async () => {
    show();
    await drop(
      new File(['BEGIN:VEVENT\nDTSTART:20270618T100000Z\nSUMMARY:Krogen\nEND:VEVENT'], 'x.ics'),
    );
    const select = within(card('Krogen')).getByLabelText('What Krogen is') as HTMLSelectElement;
    expect(select.value).toBe('other');
    fireEvent.change(select, { target: { value: 'meal' } });
    await click(card('Krogen'), 'Add to the plan');
    expect(sent('saveActivity')[0]).toMatchObject({
      type: 'meal',
      config: { mealKind: 'lunch', restaurant: { name: 'Krogen' } },
    });
  });

  it('keeps a PDF only when asked, for the organizers', async () => {
    show();
    await drop(new File(['%PDF'], 'Ticket 7.pdf', { type: 'application/pdf' }));
    expect(upload).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Keep as a document' }));
    });
    expect(upload.mock.calls[0]![1]).toMatchObject({ purpose: 'document' });
    expect(sent('saveDocument')[0]).toMatchObject({
      memberId: 'me1',
      title: 'Ticket 7',
      uploadId: 'u1',
    });
  });
});

describe('a booking as a step', () => {
  const words = { title: 'X', reference: null, note: '' };
  it('gives a hotel without times its usual hours, and another booking the whole day', () => {
    const day = momentOf('2027-06-18')!;
    expect(draftOf(booking('checkIn', day), zone, words)).toMatchObject({
      startTime: '16:00',
      allDay: false,
      art: 'hotel',
    });
    expect(draftOf(booking('event', day), zone, words)).toMatchObject({ allDay: true });
  });

  it('reads a time without a zone as the trip’s, and another zone’s time in the trip’s', () => {
    const start = (at: string) => draftOf(booking('flight', momentOf(at)!), zone, words).startTime;
    expect(start('2027-06-18T09:00')).toBe('09:00');
    expect(start('2027-06-18T09:00+03:00')).toBe('08:00');
  });

  it('ends a crossing of two nights on its own day', () => {
    const draft = draftOf(
      booking('ferry', momentOf('2027-06-18T18:00+02:00')!, {
        end: momentOf('2027-06-20T20:00+02:00'),
      }),
      zone,
      words,
    );
    expect(inputFrom(draft, 't', zone).endAt).toBe('2027-06-20T18:00:00.000Z');
    // Changed by hand: an end before the start is the next morning.
    expect(inputFrom({ ...draft, endTime: '07:00', endDays: 0 }, 't', zone).endAt).toBe(
      '2027-06-19T05:00:00.000Z',
    );
    expect(inputFrom({ ...draft, endTime: '19:00', endDays: 0 }, 't', zone).endAt).toBe(
      '2027-06-18T17:00:00.000Z',
    );
  });

  it('knows a leg that is planned already by its time', () => {
    const plan = [
      {
        id: 'a',
        type: 'transport',
        title: { default: 'Boat' },
        startAt: '2027-06-18T08:00:00Z',
        status: 'planned',
      },
    ] as unknown as Parameters<typeof alreadyPlanned>[1];
    const at = (time: string) =>
      alreadyPlanned(booking('ferry', momentOf(`2027-06-18T${time}+02:00`)!), plan, zone, 'Ferry');
    expect(at('10:10')?.id).toBe('a');
    expect(at('11:00')).toBeNull();
  });
});
