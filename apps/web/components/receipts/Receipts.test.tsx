import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReceiptItem } from '@/lib/parse/company';
import type { Timeline } from '@/lib/parse/timeline';
import en from '@/messages/en.json';
import { Receipts, ReceiptsLink, ReceiptsWaiting } from './Receipts';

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
vi.mock('@/lib/files/urls', () => ({ useFileUrls: () => ({ data: undefined }) }));
vi.mock('@/components/ui/SecureImage', () => ({ SecureImage: () => null }));
vi.mock('@/components/files/UploadButton', () => ({
  UploadButton: ({
    label,
    onUploaded,
  }: {
    label: string;
    onUploaded: (r: { uploadId: string }, f: File) => void;
  }) => (
    <button
      onClick={() =>
        onUploaded({ uploadId: 'up1' }, new File(['x'], 'lunch.pdf', { type: 'application/pdf' }))
      }
    >
      {label}
    </button>
  ),
}));
let receipts: ReceiptItem[];
vi.mock('@/lib/parse/company', () => ({
  receiptsKey: (tripId: string) => ['receipts', tripId],
  useReceipts: () => ({ data: receipts, isPending: false }),
}));
let organizer: boolean;
let rules: { currency: string; note?: string } | null;
let secondOrganizer: boolean;
const timeline = () =>
  ({
    trip: {
      id: 't1',
      status: 'live',
      timeZone: 'Europe/Stockholm',
      settings: { currency: 'EUR' },
      receipts: rules,
    },
    me: { memberId: 'me', isOrganizer: organizer },
    roster: [
      { id: 'me', displayName: 'Anna', userId: 'u1', role: 'owner' },
      { id: 'lukas', displayName: 'Lukas Berg', userId: 'u2', role: 'member' },
      {
        id: 'sara',
        displayName: 'Sara',
        userId: 'u3',
        role: secondOrganizer ? 'co_organizer' : 'member',
      },
    ],
  }) as unknown as Timeline;
vi.mock('@/lib/parse/timeline', async (original) => ({
  ...(await original<object>()),
  useTimeline: () => ({ data: timeline() }),
}));

const receipt = (id: string, over: Partial<ReceiptItem> = {}): ReceiptItem =>
  ({
    id,
    memberId: 'lukas',
    number: 1,
    amount: 100,
    currency: 'SEK',
    what: id,
    note: null,
    day: '2026-12-29',
    status: 'sent',
    reason: null,
    file: { contentType: 'application/pdf', size: 1 },
    ...over,
  }) as ReceiptItem;
const show = (ui: ReactNode) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <NextIntlClientProvider
        locale="en"
        messages={en}
        timeZone="UTC"
        now={new Date('2026-12-29T12:00:00Z')}
      >
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const plain = (text: string | null) =>
  (text ?? '').replace(/[\u2066-\u2069]/g, '').replace(/ /g, ' ');

beforeEach(() => {
  calls.mockReset().mockResolvedValue({});
  organizer = false;
  secondOrganizer = false;
  rules = { currency: 'SEK', note: 'Meals up to 150 kr' };
  receipts = [];
});
afterEach(cleanup);

describe('receipts for a member', () => {
  it('says what is paid back, and sends a receipt once photo, amount and what it was for are there', async () => {
    show(<Receipts tripId="t1" />);
    expect(screen.getByText('Meals up to 150 kr')).toBeTruthy();
    expect(screen.getByText('No receipts yet')).toBeTruthy();
    click('Add a receipt');
    const dialog = within(screen.getByRole('dialog'));
    const send = () => fireEvent.click(dialog.getByRole('button', { name: 'Send' }));
    send();
    expect(dialog.getByText('Add a photo or a PDF of the receipt.')).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'Take or choose' }));
    expect(dialog.getByText('lunch.pdf')).toBeTruthy();
    send();
    expect(dialog.getByText('Type the amount, 149.50 for example.')).toBeTruthy();
    // A comma for the decimals, as most of our members write it.
    fireEvent.change(dialog.getByLabelText('Amount'), { target: { value: '149,50' } });
    send();
    expect(dialog.getByText('Say what it was for.')).toBeTruthy();
    fireEvent.change(dialog.getByLabelText('What was it for?'), { target: { value: ' Lunch ' } });
    expect(calls).not.toHaveBeenCalled();
    send();
    await waitFor(() =>
      expect(calls).toHaveBeenCalledWith('saveReceipt', {
        tripId: 't1',
        uploadId: 'up1',
        amount: 149.5,
        currency: 'SEK',
        what: 'Lunch',
        day: '2026-12-29',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows why a receipt was not paid back, and never the organizers’ buttons', () => {
    receipts = [receipt('Taxi', { memberId: 'me', status: 'declined', reason: 'Take the bus' })];
    show(<Receipts tripId="t1" />);
    click(/Taxi/);
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('Take the bus')).toBeTruthy();
    for (const name of ['Approve', 'Decline', 'Undo', 'Change'])
      expect(dialog.queryByRole('button', { name })).toBeNull();
    expect(screen.queryByText('For finance')).toBeNull();
  });

  it('takes a receipt back only after asking again', async () => {
    receipts = [receipt('Lunch', { memberId: 'me' })];
    show(<Receipts tripId="t1" />);
    click(/Lunch/);
    click('Take it back');
    expect(calls).not.toHaveBeenCalled();
    click('Yes, delete the receipt');
    await waitFor(() =>
      expect(calls).toHaveBeenCalledWith('deleteReceipt', { receiptId: 'Lunch' }),
    );
  });

  it('says that receipts are off, and offers a member nothing to press', () => {
    rules = null;
    show(<Receipts tripId="t1" />);
    expect(screen.getByText('Receipts are off')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('receipts for an organizer', () => {
  beforeEach(() => {
    organizer = true;
  });

  it('are turned on with what is paid back', async () => {
    rules = null;
    show(<Receipts tripId="t1" />);
    click('Turn receipts on');
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText(/What you pay back/), { target: { value: 'Buses' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Turn receipts on' }));
    await waitFor(() =>
      expect(calls).toHaveBeenCalledWith('saveReceiptRules', {
        tripId: 't1',
        rules: { currency: 'EUR', note: 'Buses' },
      }),
    );
  });

  it('declines only with a reason', async () => {
    receipts = [receipt('Taxi')];
    show(<Receipts tripId="t1" />);
    expect(screen.getByText('Waiting for an answer')).toBeTruthy();
    click(/Taxi/);
    click('Decline');
    const dialog = within(screen.getByRole('dialog'));
    const decline = dialog.getByRole('button', { name: 'Decline' }) as HTMLButtonElement;
    expect(decline.disabled).toBe(true);
    expect(dialog.getByText('Lukas reads this.')).toBeTruthy();
    fireEvent.change(dialog.getByLabelText('Why not?'), { target: { value: 'Take the bus' } });
    fireEvent.click(decline);
    await waitFor(() =>
      expect(calls).toHaveBeenCalledWith('decideReceipts', {
        tripId: 't1',
        receiptIds: ['Taxi'],
        decision: 'decline',
        reason: 'Take the bus',
      }),
    );
  });

  it('pays one member everything in one press, currencies side by side', async () => {
    receipts = [
      receipt('Lunch', { status: 'approved' }),
      receipt('Bus', { status: 'approved', amount: 49.5 }),
      receipt('Ferry', { status: 'approved', amount: 12, currency: 'EUR' }),
      receipt('Old', { status: 'paid' }),
    ];
    show(<Receipts tripId="t1" />);
    const card = screen.getByRole('article');
    expect(plain(card.querySelector('p')!.textContent)).toMatch(/149\.50.*\+.*12/);
    expect(screen.getByText('Done (1)')).toBeTruthy();
    expect(screen.getByText('For finance')).toBeTruthy();
    click('Lukas Berg: paid back');
    await waitFor(() =>
      expect(calls).toHaveBeenCalledWith('decideReceipts', {
        tripId: 't1',
        receiptIds: ['Lunch', 'Bus', 'Ferry'],
        decision: 'pay',
      }),
    );
  });

  it('leave their own receipt to another organizer, where there is one', () => {
    receipts = [receipt('Fuel', { memberId: 'me' })];
    secondOrganizer = true;
    show(<Receipts tripId="t1" />);
    click(/Fuel/);
    expect(screen.getByText('Another organizer decides on your receipts.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    cleanup();
    secondOrganizer = false;
    show(<Receipts tripId="t1" />);
    click(/Fuel/);
    expect(screen.getByRole('button', { name: 'Approve' })).toBeTruthy();
  });
});

describe('where receipts are found', () => {
  it('the dashboard counts what waits for others’ decisions, and is silent otherwise', () => {
    organizer = true;
    receipts = [receipt('Mine', { memberId: 'me' }), receipt('Paid', { status: 'paid' })];
    const { container, unmount } = show(<ReceiptsWaiting timeline={timeline()} />);
    expect(container.textContent).toBe('');
    unmount();
    receipts = [receipt('A'), receipt('B')];
    show(<ReceiptsWaiting timeline={timeline()} />);
    expect(screen.getByText('2 receipts wait for an answer')).toBeTruthy();
  });

  it('the documents page links to them only while they are on', () => {
    const { container, unmount } = show(<ReceiptsLink timeline={timeline()} />);
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/trips/t1/receipts');
    unmount();
    rules = null;
    expect(show(<ReceiptsLink timeline={timeline()} />).container.textContent).toBe('');
  });
});
