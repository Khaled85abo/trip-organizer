import { act, cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BigScreenView } from '@trip-organizer/shared';
import messages from '@/messages/en.json';
import { BigScreen } from './BigScreen';

const cloud = vi.hoisted(() => vi.fn());
vi.mock('@/lib/parse/cloud', () => ({ cloud }));
vi.mock('@/components/weather/WeatherLive', () => ({ WeatherLive: () => null }));

const step = (id: string, title: string, startAt: string, endAt: string | null = null) => ({
  id,
  title: { default: title },
  art: 'pin',
  startAt,
  endAt,
  allDay: false,
  place: null,
  delayMinutes: null as number | null,
});
const view = (extra: Partial<BigScreenView> = {}): BigScreenView => ({
  mode: 'day',
  trip: {
    title: { default: 'Kick-off' },
    emoji: null,
    themeId: 'home',
    timeZone: 'Europe/Stockholm',
    startDate: '2027-06-10T22:00:00Z',
    endDate: '2027-06-11T22:00:00Z',
  },
  now: '2027-06-11T10:40:00Z',
  days: [
    {
      date: '2027-06-11',
      steps: [
        step('a', 'Boat', '2027-06-11T07:00:00Z', '2027-06-11T08:00:00Z'),
        step('b', 'Lunch', '2027-06-11T10:30:00Z', '2027-06-11T12:00:00Z'),
        { ...step('c', 'Museum', '2027-06-11T12:30:00Z'), delayMinutes: 15 },
      ],
    },
  ],
  photos: [],
  ...extra,
});
let answer: () => Promise<BigScreenView>;

const show = (initial: BigScreenView | null, ended = false) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <BigScreen token="t" initial={initial} ended={ended} />
    </NextIntlClientProvider>,
  );
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('a big screen', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    // The TV's own clock is three years off: only the server's counts.
    vi.useFakeTimers({ now: new Date('2024-01-01T00:00:00Z') });
    answer = () => Promise.resolve(view());
    cloud
      .mockReset()
      .mockImplementation((name: string) =>
        name === 'bigScreenView' ? answer() : Promise.reject(new Error('no sky')),
      );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shows now, next and the day by the server’s clock', async () => {
    show(view());
    await pass(100);
    expect(screen.getByRole('heading', { name: 'Lunch' })).toBeTruthy();
    expect(screen.getByText('12:40 PM')).toBeTruthy();
    expect(screen.getByText('Now')).toBeTruthy();
    expect(screen.getAllByText('Museum')).toHaveLength(2);
    expect(screen.getByText('15 min late')).toBeTruthy();
    expect(
      screen.getAllByRole('listitem').find((li) => li.getAttribute('aria-current'))?.textContent,
    ).toContain('Lunch');
  });

  it('follows the organizer’s switch within seconds', async () => {
    show(view());
    await pass(100);
    answer = () => Promise.resolve(view({ mode: 'photos', days: [] }));
    await pass(6_000);
    expect(screen.getByText('The trip’s photos show here')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Lunch' })).toBeNull();
  });

  it('keeps the last view without a connection, asks less often, and says so', async () => {
    show(view());
    await pass(100);
    answer = () => Promise.reject(new Error('network'));
    const before = cloud.mock.calls.length;
    await pass(120_000);
    expect(screen.getByRole('heading', { name: 'Lunch' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(messages.bigScreen.offline);
    expect(cloud.mock.calls.length - before).toBeLessThan(8);
    answer = () => Promise.resolve(view());
    await pass(61_000);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('goes dark when the link ends, and stops asking', async () => {
    show(view());
    await pass(100);
    answer = () => Promise.reject(Object.assign(new Error('LINK_INVALID'), { code: 142 }));
    await pass(6_000);
    expect(screen.getByText('This screen has ended')).toBeTruthy();
    const asked = cloud.mock.calls.length;
    await pass(120_000);
    expect(cloud.mock.calls.length).toBe(asked);
    cleanup();
    show(null, true);
    expect(screen.getByText('This screen has ended')).toBeTruthy();
  });

  it('waits for a server that is starting instead of ending', async () => {
    show(null);
    expect(screen.getByRole('status').textContent).toBe('Connecting…');
    await pass(100);
    expect(screen.getByRole('heading', { name: 'Lunch' })).toBeTruthy();
  });
});
