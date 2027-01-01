import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FollowLeg, FollowView } from '@trip-organizer/shared';
import messages from '@/messages/en.json';
import type * as CloudModule from '@/lib/parse/cloud';

const cloud = vi.fn<(name: string, params: object) => Promise<unknown>>();
vi.mock('@/lib/parse/cloud', async (original) => ({
  ...(await original<typeof CloudModule>()),
  cloud,
}));
const { Follow } = await import('./Follow');

const leg = (over: Partial<FollowLeg> = {}): FollowLeg => ({
  key: 'k1',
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
const view = (...legs: FollowLeg[]): FollowView => ({
  name: 'Ben',
  themeId: 'home',
  now: new Date().toISOString(),
  legs,
});
const show = (initial: FollowView | null, ended = false) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <Follow token="t" initial={initial} ended={ended} />
    </NextIntlClientProvider>,
  );
const now = () => document.querySelector('#follow-now')!.textContent;
const at = (iso: string) => vi.setSystemTime(new Date(iso));

describe('What the people at home see', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    cloud.mockReset();
    at('2027-06-02T06:00:00Z');
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('says what the plan says, and landed only on the traveller’s own word', () => {
    show(view(leg()));
    expect(now()).toBe('Ben flies in 2 hours');
    cleanup();
    at('2027-06-02T09:00:00Z');
    show(view(leg()));
    expect(now()).toBe('Should be in the air');
    cleanup();
    at('2027-06-02T10:30:00Z');
    show(view(leg()));
    expect(now()).toBe('Should have landed');
    expect(screen.getByText(/No word from Ben yet/)).toBeTruthy();
    cleanup();
    show(view(leg({ arrivedAt: '2027-06-02T10:12:00.000Z' })));
    expect(now()).toBe('Ben has landed');
    expect(screen.getByText(/Ben said so at/)).toBeTruthy();
  });

  it('asks again each minute, keeps the last answer offline, and stops when the link ended', async () => {
    show(view(leg()));
    cloud.mockRejectedValueOnce(new Error('CONNECTION_FAILED'));
    await act(async () => vi.advanceTimersByTimeAsync(60_000));
    expect(screen.getByText(/No connection. This is from/)).toBeTruthy();
    expect(now()).toMatch(/^Ben flies/);
    cloud.mockResolvedValueOnce(view(leg({ onboardAt: '2027-06-02T06:01:00.000Z' })));
    await act(async () => vi.advanceTimersByTimeAsync(60_000));
    expect(now()).toBe('Ben is on board');
    cloud.mockRejectedValueOnce(new Error('LINK_INVALID'));
    await act(async () => vi.advanceTimersByTimeAsync(60_000));
    expect(screen.getByText('This page has ended')).toBeTruthy();
    const asked = cloud.mock.calls.length;
    await act(async () => vi.advanceTimersByTimeAsync(180_000));
    expect(cloud.mock.calls.length).toBe(asked);
  });

  it('asks by itself when the server was away, and never for a link that ended', async () => {
    cloud.mockResolvedValue(view());
    show(null, true);
    expect(screen.getByText('This page has ended')).toBeTruthy();
    expect(cloud).not.toHaveBeenCalled();
    cleanup();
    show(null);
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByText('No journeys yet')).toBeTruthy();
  });

  it('asks for emails in the reader’s language and time zone, and says where to look', async () => {
    cloud.mockResolvedValue({});
    show(view(leg()));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: ' mum@example.test ' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Ask for emails' })));
    expect(cloud).toHaveBeenCalledWith('followEmail', {
      token: 't',
      email: 'mum@example.test',
      locale: 'en',
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    expect(screen.getByText(messages.follow.mailSent)).toBeTruthy();
  });
});
