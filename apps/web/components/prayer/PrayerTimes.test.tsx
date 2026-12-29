import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '@/messages/en.json';
import type { Timeline } from '@/lib/parse/timeline';
import { PrayerCard } from './PrayerCard';
import { PrayerTimesScreen } from './PrayerTimes';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const step = (id: string, startAt: string, name: string, geo: { lat: number; lng: number }) => ({
  id,
  type: 'custom',
  title: { default: id },
  startAt,
  endAt: null,
  status: 'planned',
  participation: 'everyone',
  config: {},
  location: { name, geo },
});
const timeline = {
  trip: {
    id: 't1',
    title: { default: 'Spring' },
    timeZone: 'Asia/Damascus',
    startDate: '2027-03-01T00:00:00Z',
    endDate: '2027-03-03T00:00:00Z',
    destination: 'Aleppo',
    destinationGeo: { lat: 36.2, lng: 37.16 },
    settings: {},
  },
  me: { userId: 'u1', memberId: 'm1' },
  activities: [step('citadel', '2027-03-02T07:00:00Z', 'Citadel', { lat: 36.199, lng: 37.163 })],
  actions: [],
  responses: [],
  choices: [],
  roster: [],
  changes: [],
  skips: [],
  pods: [],
} as unknown as Timeline;

vi.mock('@/lib/parse/timeline', async (original) => ({
  ...(await original<object>()),
  useTimeline: () => ({ data: timeline, isPending: false }),
}));

const show = (ui: ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Damascus">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

describe('prayer times', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    // 2 March 2027, 14:00 in Damascus: between Dhuhr and Asr.
    vi.useFakeTimers({ now: new Date('2027-03-02T11:00:00Z'), shouldAdvanceTime: true });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shows today at the place of the plan, with the next prayer marked', () => {
    show(<PrayerTimesScreen tripId="t1" />);
    expect(screen.getByRole('heading', { name: 'Tuesday, March 2' })).toBeTruthy();
    expect(screen.getByText('Citadel')).toBeTruthy();
    const asr = screen.getByText('Asr').closest('div')!;
    expect(asr.getAttribute('aria-current')).toBe('true');
    expect(asr.textContent).toContain('(next)');

    fireEvent.click(screen.getByRole('button', { name: 'The next day' }));
    expect(screen.getByRole('heading', { name: 'Wednesday, March 3' })).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'The next day' }).disabled).toBe(
      true,
    );
    expect(screen.queryByText('(next)', { exact: false })).toBeNull();
  });

  it('stays off My trip until the member asks, and is kept on the phone alone', async () => {
    const card = show(<PrayerCard timeline={timeline} />);
    expect(card.container.innerHTML).toBe('');
    card.unmount();

    const page = show(<PrayerTimesScreen tripId="t1" />);
    fireEvent.click(screen.getByRole('switch', { name: 'Show the next prayer on My trip' }));
    fireEvent.click(screen.getByRole('switch', { name: 'I am fasting' }));
    expect(screen.getByText('· suhoor ends')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('to_prayer:u1')!)).toMatchObject({
      shown: true,
      fasting: true,
    });
    page.unmount();

    show(<PrayerCard timeline={timeline} />);
    const link = await screen.findByRole('link');
    expect(link.getAttribute('href')).toBe('/trips/t1/prayer');
    expect(link.textContent).toMatch(/^Asr at 3:\d\d\sPMIftar at 6:\d\d\sPM$/);
  });

  it('gives the direction of the Qibla in degrees without a compass', () => {
    show(<PrayerTimesScreen tripId="t1" />);
    // From Aleppo, Mecca lies almost due south, a little to the east.
    expect(screen.getByText(/^1[67]\d° clockwise from north$/)).toBeTruthy();
  });
});
