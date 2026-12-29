import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '@/messages/en.json';
import { NameGame } from './NameGame';

const names = ['Aino', 'Björn', 'Chadi', 'Dilek', 'Elena'];
const trip = vi.hoisted(() => ({ nameGame: true, photos: 5 }));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ userId: 'u1', sessionToken: 's' }),
}));
vi.mock('@/lib/parse/timeline', () => ({
  useTimeline: () => ({
    data: { me: { memberId: 'Me' }, trip: { settings: { nameGame: trip.nameGame } } },
  }),
}));
vi.mock('@/lib/parse/media', () => ({
  useDirectory: () => ({
    data: [...names, 'Me'].map((name, i) => ({
      id: name,
      displayName: name,
      hasPhoto: name === 'Me' || i < trip.photos,
    })),
  }),
}));
vi.mock('@/components/ui/SecureImage', () => ({
  SecureImage: ({ objectId, alt }: { objectId: string; alt: string }) => (
    <span data-testid={alt ? 'face' : 'other'} data-id={objectId} />
  ),
}));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const show = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <NameGame tripId="t1" />
    </NextIntlClientProvider>,
  );
const face = () => screen.getByTestId('face').dataset.id!;
const others = () =>
  screen.getAllByRole('button').filter((b) => names.includes(b.textContent ?? ''));
const answer = (right: boolean) =>
  fireEvent.click(others().find((b) => (b.textContent === face()) === right)!);

describe('The name game', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    trip.nameGame = true;
    trip.photos = 5;
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('runs for a minute, keeps the score on the phone and shows the faces missed', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(others()).toHaveLength(4);
    const missed = face();
    answer(false);
    expect(screen.getByText(`This is ${missed}`)).toBeTruthy();
    // A second tap on the same face counts for nothing.
    answer(true);
    act(() => void vi.advanceTimersByTime(2300));
    expect(face()).not.toBe(missed);
    answer(true);
    act(() => void vi.advanceTimersByTime(800));
    for (let i = 0; i < 61; i++) act(() => void vi.advanceTimersByTime(1000));
    expect(screen.getByText('1 of 2 right')).toBeTruthy();
    expect(screen.getByText(missed)).toBeTruthy();
    const kept = JSON.parse(localStorage.getItem('to_names:u1:t1')!);
    expect(kept[missed]).toEqual({ row: 0, wrong: 1 });
    expect(Object.keys(kept)).toHaveLength(2);
    expect(kept.Me).toBeUndefined();
  });

  it('without the clock, waits for the player', () => {
    show();
    fireEvent.click(screen.getByRole('switch'));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const first = face();
    answer(true);
    act(() => void vi.advanceTimersByTime(120_000));
    expect(face()).toBe(first);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(face()).not.toBe(first);
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.getByText('1 of 1 right')).toBeTruthy();
  });

  it('says why it cannot be played', () => {
    trip.photos = 3;
    show();
    expect(screen.getByText('Not enough photos yet')).toBeTruthy();
    cleanup();
    trip.nameGame = false;
    show();
    expect(screen.getByText('The name game is turned off for this trip')).toBeTruthy();
  });
});
