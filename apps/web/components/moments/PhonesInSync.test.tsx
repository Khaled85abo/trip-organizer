import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { SyncMoment } from '@trip-organizer/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '@/messages/en.json';
import { PhonesInSync } from './PhonesInSync';

const START = Date.parse('2026-06-05T18:00:00.000Z');
/** This phone's clock is three minutes behind the server's. */
const BEHIND = 180_000;

let data: { moment: SyncMoment | null; offset: number };
let safety: { open: object | null };
vi.mock('@/lib/parse/sharedMoments', () => ({ useSyncMoment: () => ({ data }) }));
vi.mock('@/lib/parse/companions', () => ({ useSafety: () => ({ data: safety }) }));

const moment = (over: Partial<SyncMoment>): SyncMoment => ({
  id: 'one',
  kind: 'countdown',
  text: null,
  startAt: new Date(START).toISOString(),
  endsAt: new Date(START + 18_000).toISOString(),
  ...over,
});
const ui = () => (
  <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
    <div data-theme="home">
      <PhonesInSync tripId="t1" />
    </div>
  </NextIntlClientProvider>
);
/** The phone hears of the moment when the server's clock says `at`. */
const show = (over: Partial<SyncMoment>, at: number) => {
  vi.setSystemTime(at - BEHIND);
  data = { moment: moment(over), offset: BEHIND };
  const view = render(ui());
  pass(0);
  return view;
};
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  safety = { open: null };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('phones in sync', () => {
  it('get ready, count together by the server’s clock, cheer and go away', () => {
    show({ text: 'Happy birthday, Omar!' }, START - 4_300);
    expect(screen.getByText('Count out loud together', { selector: 'p' })).toBeTruthy();
    pass(4_300);
    expect(screen.getByText('10')).toBeTruthy();
    pass(7_000);
    expect(screen.getByText('3')).toBeTruthy();
    pass(3_000);
    expect(screen.getByText('Happy birthday, Omar!')).toBeTruthy();
    pass(8_000);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('join where the others are when they open the trip late', () => {
    show({}, START + 5_600);
    expect(screen.getByText('5')).toBeTruthy();
    pass(400);
    expect(screen.getByText('4')).toBeTruthy();
  });

  it('close with a tap or Escape, and still take part in the next one', () => {
    const view = show({ kind: 'light' }, START + 1_000);
    fireEvent.click(screen.getByRole('button', { name: 'Close on this phone' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    data = { moment: moment({ id: 'two', kind: 'toast' }), offset: BEHIND };
    view.rerender(ui());
    pass(0);
    expect(screen.getByText('Cheers!')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stop when the organizer stops them, and wait behind a safety check', () => {
    const view = show({ kind: 'wave' }, START + 2_000);
    expect(screen.getByText('And down')).toBeTruthy();
    safety = { open: { id: 's1' } };
    view.rerender(ui());
    expect(screen.queryByRole('dialog')).toBeNull();
    safety = { open: null };
    data = { moment: null, offset: BEHIND };
    view.rerender(ui());
    pass(0);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
