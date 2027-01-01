import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RollCallState, RollCallView } from '@trip-organizer/shared';
import messages from '@/messages/en.json';
import type { OutboxEntry } from '@/lib/offline/outboxRules';
import type { Timeline } from '@/lib/parse/timeline';
import { RollCall, withTick, withWaiting } from './RollCall';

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
    status: 'active',
  },
  me: { memberId: 'me1', role: 'helper', isOrganizer: false },
  roster: [{ id: 'me1', displayName: 'Omar Haddad' }],
  activities: [
    {
      id: 'ferry',
      type: 'transport',
      title: { default: 'Ferry back' },
      startAt: '2027-06-18T10:30:00.000Z',
      status: 'planned',
      config: {},
    },
  ],
} as unknown as Timeline;
const person = (memberId: string, name: string, at: string | null = null) => ({
  memberId,
  name,
  at,
  by: at ? 'Sara' : null,
});
const state = (): RollCallState => ({
  id: 'call1',
  activityId: 'ferry',
  startedAt: '2027-06-18T10:00:00.000Z',
  startedBy: 'Sara',
  endedAt: null,
  expected: [person('m1', 'Ahmed'), person('m2', 'Maja', '2027-06-18T10:01:00.000Z')],
  notExpected: [person('m3', 'Jonas')],
});
let view: RollCallView;
let role = 'helper';
const calls = vi.hoisted(() => vi.fn());
const send = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => 'sent'));
vi.mock('@/lib/parse/timeline', async (original) => ({
  ...(await original<object>()),
  useTimeline: () => ({ data: { ...timeline, me: { ...timeline.me, role } } }),
}));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 's' }),
}));
vi.mock('@/lib/pwa/connection', async (original) => ({
  ...(await original<object>()),
  useConnection: () => ({ online: true }),
}));
vi.mock('@/lib/offline/outbox', () => ({
  useOutbox: () => [],
  useDismissOutbox: () => () => undefined,
  useSendOrQueue: () => send,
}));
const answer = vi.hoisted(() => ({ of: (_name: string, _params: never): unknown => ({}) }));
answer.of = (name: string, params: unknown) => {
  calls(name, params);
  return name === 'rollCall' ? view : {};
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

const show = async () => {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <NextIntlClientProvider
        locale="en"
        messages={messages}
        timeZone="Europe/Stockholm"
        now={new Date('2027-06-18T10:05:00.000Z')}
      >
        <RollCall tripId="trip1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  await act(async () => undefined);
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-06-18T10:05:00.000Z'), toFake: ['Date'] });
  view = { current: state(), past: [], codes: {} };
  role = 'helper';
});
afterEach(() => {
  cleanup();
  calls.mockClear();
  send.mockClear();
  vi.useRealTimers();
});

describe('the count', () => {
  it('takes the later word about a member, expected or not', () => {
    const at = '2027-06-18T10:04:00.000Z';
    const here = withTick(state(), { memberId: 'm3', here: true, at, by: 'Omar' });
    expect(here.notExpected[0]).toEqual({ ...person('m3', 'Jonas'), at, by: 'Omar' });
    const gone = withTick(state(), { memberId: 'm2', here: false, at, by: 'Omar' });
    expect(gone.expected[1]).toEqual(person('m2', 'Maja'));
  });

  it('adds what waits on this phone for this count only', () => {
    const entry = (rollCallId: string, memberId: string, status = 'pending') =>
      ({
        id: `${rollCallId}${memberId}`,
        status,
        write: {
          fn: 'rollCallTick',
          params: { rollCallId, memberId, here: true },
          at: '2027-06-18T10:04:00.000Z',
        },
      }) as unknown as OutboxEntry;
    const at = (entries: OutboxEntry[]) => withWaiting(state(), entries, 'Omar').expected[0]!.at;
    expect(at([entry('call1', 'm1')])).toBe('2027-06-18T10:04:00.000Z');
    expect(at([entry('call0', 'm1')])).toBeNull();
    expect(at([entry('call1', 'm1', 'error')])).toBeNull();
  });
});

describe('RollCall', () => {
  it('names who is missing first and ticks one off at once', async () => {
    await show();
    expect(await screen.findByText('1 of 2 here')).toBeTruthy();
    // The one sitting this step out is not missing.
    expect(screen.queryByRole('heading', { name: 'Not expected' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ahmed is here' }));
    await waitFor(() => expect(send).toHaveBeenCalled());
    expect(send.mock.calls[0]).toEqual([
      'rollCallTick',
      { rollCallId: 'call1', memberId: 'm1', here: true, at: '2027-06-18T10:05:00.000Z' },
      'trip1',
    ]);
  });

  it('asks again before it ends with somebody missing', async () => {
    await show();
    fireEvent.click(await screen.findByRole('button', { name: 'End the count' }));
    expect(calls.mock.calls.some(([name]) => name === 'endRollCall')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'End with 1 missing' }));
    await waitFor(() =>
      expect(calls.mock.calls.find(([name]) => name === 'endRollCall')?.[1]).toEqual({
        rollCallId: 'call1',
      }),
    );
  });

  it('offers the camera only where codes were printed', async () => {
    await show();
    await screen.findByText('1 of 2 here');
    expect(screen.queryByRole('button', { name: 'Scan codes' })).toBeNull();
    cleanup();
    view.codes = { abc: 'm1' };
    await show();
    expect(await screen.findByRole('button', { name: 'Scan codes' })).toBeTruthy();
  });

  it('starts with the step that is about to begin', async () => {
    view = {
      current: null,
      past: [{ ...state(), endedAt: '2027-06-18T09:00:00.000Z' }],
      codes: {},
    };
    await show();
    const step = (await screen.findByRole('combobox')) as HTMLSelectElement;
    expect(step.value).toBe('ferry');
    expect(screen.getByText('Missing: Ahmed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start counting' }));
    await waitFor(() =>
      expect(calls.mock.calls.find(([name]) => name === 'startRollCall')?.[1]).toEqual({
        tripId: 'trip1',
        activityId: 'ferry',
      }),
    );
  });

  it('is not for members, and does not even ask the server', async () => {
    role = 'member';
    await show();
    expect(screen.getByText('Only organizers and group guides can count the group.')).toBeTruthy();
    expect(calls).not.toHaveBeenCalled();
  });
});
