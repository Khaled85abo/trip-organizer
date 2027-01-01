import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomeLeg, HomeView } from '@trip-organizer/shared';
import messages from '@/messages/en.json';
import type { Timeline } from '@/lib/parse/timeline';
import type * as PreviewModule from '@/lib/preview/preview';

let home: HomeView | undefined;
const report = vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => 'sent');
let previewing = false;
vi.mock('@/lib/parse/atHome', () => ({
  useHome: (_: string, enabled: boolean) => ({ data: enabled ? home : undefined }),
  useReportLeg: () => report,
}));
vi.mock('@/lib/preview/preview', async (original) => ({
  ...(await original<typeof PreviewModule>()),
  useIsPreviewing: () => previewing,
}));
let outbox: object[] = [];
vi.mock('@/lib/offline/outbox', () => ({ useOutbox: () => outbox }));
vi.mock('@/components/pwa/OutboxNote', () => ({ OutboxNote: () => null }));

const { HomeCard } = await import('./HomeCard');

const flight = (over: Partial<HomeLeg> = {}): HomeLeg => ({
  id: 'f1',
  own: false,
  title: { default: 'To Paris' },
  shown: true,
  blocked: null,
  mode: 'flight',
  from: 'Arlanda',
  to: 'Paris',
  number: 'SK 1415',
  startAt: '2027-06-02T08:00:00.000Z',
  endAt: '2027-06-02T10:00:00.000Z',
  delayMinutes: 0,
  cancelled: false,
  onboardAt: null,
  arrivedAt: null,
  ...over,
});
const view = (legs: HomeLeg[], names = ['Mum and Dad']): HomeView => ({
  on: true,
  ends: '2027-06-10T00:00:00.000Z',
  legs,
  links: names.map((name, i) => ({ id: `l${i}`, name, locale: 'en', token: 'x' })),
});
const timeline = (atHome = true) =>
  ({ trip: { id: 't1', settings: { atHome } } }) as unknown as Timeline;
const show = (atHome = true) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <HomeCard timeline={timeline(atHome)} />
    </NextIntlClientProvider>,
  );
const waitingToSend = {
  id: 1,
  write: { fn: 'reportHomeLeg', params: {}, tripId: 't1', target: 'f1', at: '' },
  status: 'pending',
  paused: true,
  error: null,
};
const at = (iso: string) => vi.setSystemTime(new Date(iso));

describe('The card for the people at home', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    at('2027-06-02T10:05:00Z');
    previewing = false;
    outbox = [];
    report.mockClear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('asks whether the plane has landed, says whom it tells, and takes it back', async () => {
    home = view([flight()], ['Mum and Dad', 'Sam']);
    show();
    expect(screen.getByRole('status').textContent).toBe('Landed?');
    expect(screen.getByText('Tell Mum and Dad and Sam.')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'I’ve landed' })));
    expect(report).toHaveBeenLastCalledWith('f1', 'arrived', true);
    expect(screen.getByRole('status').textContent).toBe('Done. They can see it.');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Undo' })));
    expect(report).toHaveBeenLastCalledWith('f1', 'arrived', false);
    expect(screen.getByRole('status').textContent).toBe('Landed?');
  });

  it('asks about boarding shortly before, and not the day before', () => {
    home = view([flight()]);
    at('2027-06-02T07:30:00Z');
    show();
    expect(screen.getByRole('button', { name: 'I’m on board' })).toBeTruthy();
    cleanup();
    at('2027-06-01T12:00:00Z');
    expect(show().container.innerHTML).toBe('');
  });

  it('is not there for a member nobody follows, a hidden journey, or a trip that turned it off', () => {
    home = view([flight()], []);
    expect(show().container.innerHTML).toBe('');
    home = view([flight({ shown: false })]);
    expect(show().container.innerHTML).toBe('');
    home = view([flight({ blocked: 'undecided' })]);
    expect(show().container.innerHTML).toBe('');
    home = view([flight()]);
    expect(show(false).container.innerHTML).toBe('');
    previewing = true;
    expect(show().container.innerHTML).toBe('');
  });

  it('does not claim that they can see it while it waits for a signal', async () => {
    home = view([flight()]);
    report.mockImplementationOnce(async () => {
      outbox = [waitingToSend];
      return 'queued';
    });
    show();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'I’ve landed' })));
    expect(screen.getByRole('status').textContent).toBe('Noted');
  });

  it('asks again when what was said did not get through', async () => {
    home = view([flight({ mode: 'train' })]);
    report.mockRejectedValueOnce(Object.assign(new Error('LEG_NOT_NOW'), { code: 142 }));
    show();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'I’ve arrived' })));
    expect(screen.getByText(messages.errors.LEG_NOT_NOW)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'I’ve arrived' })).toBeTruthy();
  });
});
