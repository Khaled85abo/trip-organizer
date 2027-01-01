import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TripTags } from '@trip-organizer/shared';
import messages from '@/messages/en.json';
import type { Timeline } from '@/lib/parse/timeline';
import { TagSheet } from './TagSheet';
import { Tags } from './Tags';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
const timeline = {
  trip: {
    id: 'trip1',
    title: { default: 'Kick-off' },
    timeZone: 'Europe/Stockholm',
    startDate: '2027-06-17T22:00:00.000Z',
    endDate: '2027-06-19T22:00:00.000Z',
    status: 'planning',
    themeId: 'home',
  },
  me: { memberId: 'me1', isOrganizer: true },
  roster: [
    { id: 'm1', displayName: 'Ahmed Khalil', rsvp: 'yes' },
    { id: 'm2', displayName: 'Maja Lind', rsvp: 'no_reply' },
    { id: 'm3', displayName: 'Jonas Berg', rsvp: 'no' },
  ],
} as unknown as Timeline;
let tags: TripTags;
const calls = vi.hoisted(() => vi.fn());
vi.mock('@/lib/parse/timeline', async (original) => ({
  ...(await original<object>()),
  useTimeline: () => ({ data: timeline }),
}));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 's' }),
}));
const answer = vi.hoisted(() => ({ of: (_name: string, _params: never): unknown => ({}) }));
answer.of = (name: string, params: { memberIds?: string[]; kind?: string }) => {
  calls(name, params);
  if (name === 'tripTags') return tags;
  if (name === 'makeTags')
    return {
      tags: params.memberIds!.map((memberId) => ({
        id: `new-${memberId}`,
        kind: params.kind,
        memberId,
        token: 'n'.repeat(22),
      })),
    };
  return {};
};
vi.mock('@/lib/parse/cloud', async (original) => {
  const { useMutation } = await import('@tanstack/react-query');
  const cloud = async (name: string, params: never) => answer.of(name, params);
  return {
    ...(await original<object>()),
    cloud,
    useCloud: (name: string) => useMutation({ mutationFn: (params: never) => cloud(name, params) }),
  };
});

const wrap = (children: React.ReactNode) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <NextIntlClientProvider locale="en" messages={messages} timeZone="Europe/Stockholm">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
const show = async () => {
  wrap(<Tags tripId="trip1" />);
  await act(async () => undefined);
  await screen.findByRole('heading', { name: 'Badges and tags' });
};
const print = vi.fn();

beforeEach(() => {
  tags = { phone: '+46 70 123 45 67', tags: [] };
  vi.stubGlobal('print', print);
  window.print = print;
});
afterEach(() => {
  cleanup();
  calls.mockClear();
  print.mockClear();
  vi.unstubAllGlobals();
});

describe('what is printed', () => {
  const tag = { id: 't1', name: 'Ahmed Khalil', url: 'https://trips.example/t/abc' };

  it('keeps the name off the part that is worn or hangs on a bag', () => {
    for (const kind of ['wristband', 'luggage'] as const) {
      wrap(
        <TagSheet kind={kind} tags={[tag]} trip={{ title: 'Kick-off', dates: '18' }} phone="1" />,
      );
      const name = screen.getByText('Ahmed Khalil');
      // The strip to cut off has nothing but the name.
      expect(name.parentElement!.textContent).toBe('Ahmed Khalil');
      expect(name.parentElement!.className).toContain('border-dashed');
      expect(screen.queryByText('Kick-off')).toBeNull();
      cleanup();
    }
  });

  it('leaves the trip and the number out when asked to', () => {
    wrap(<TagSheet kind="badge" tags={[tag]} trip={null} phone={null} />);
    expect(screen.getByText('Ahmed Khalil')).toBeTruthy();
    expect(screen.queryByText('Kick-off')).toBeNull();
    expect(screen.queryByText(/\+46/)).toBeNull();
  });
});

describe('Tags', () => {
  it('prints nothing before it is known who to call', async () => {
    tags = { phone: null, tags: [] };
    await show();
    expect(screen.queryByRole('button', { name: /^Print/ })).toBeNull();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '+46 70 999 00 11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(calls.mock.calls.find(([name]) => name === 'saveTagPhone')?.[1]).toEqual({
        tripId: 'trip1',
        phone: '+46 70 999 00 11',
      }),
    );
  });

  it('makes the codes that are missing, then opens the print dialog', async () => {
    await show();
    // Whoever said no to the trip gets none.
    fireEvent.click(screen.getByRole('button', { name: 'Print 2' }));
    await waitFor(() =>
      expect(calls.mock.calls.find(([name]) => name === 'makeTags')?.[1]).toEqual({
        tripId: 'trip1',
        kind: 'badge',
        memberIds: ['m1', 'm2'],
      }),
    );
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    const sheet = document.querySelector('.print-sheet') as HTMLElement;
    expect(within(sheet).getByText('Maja Lind')).toBeTruthy();
    expect(within(sheet).getAllByRole('listitem').length).toBe(2);
  });

  it('prints again without new codes', async () => {
    tags.tags = ['m1', 'm2'].map((memberId) => ({
      id: memberId,
      kind: 'badge' as const,
      memberId,
      token: 'k'.repeat(22),
    }));
    await show();
    fireEvent.click(screen.getByRole('button', { name: 'Print 2' }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    expect(calls.mock.calls.some(([name]) => name === 'makeTags')).toBe(false);
  });

  it('ends the code of a lost one only after asking', async () => {
    tags.tags = [{ id: 't1', kind: 'wristband', memberId: 'm1', token: 'k'.repeat(22) }];
    await show();
    fireEvent.change(screen.getByRole('combobox', { name: 'Whose is it?' }), {
      target: { value: 'm1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lost: Wristband' }));
    expect(calls.mock.calls.some(([name]) => name === 'endTag')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'End the code' }));
    await waitFor(() =>
      expect(calls.mock.calls.find(([name]) => name === 'endTag')?.[1]).toEqual({ tagId: 't1' }),
    );
  });
});
