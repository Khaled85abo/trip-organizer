import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { AnchorHTMLAttributes } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { TripSummary } from '@/lib/parse/trips';
import en from '@/messages/en.json';

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  Link: ({
    href,
    ...props
  }: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
    href: string | { pathname: string; query: Record<string, string> };
  }) => (
    <a
      href={
        typeof href === 'string'
          ? href
          : `${href.pathname}?${new URLSearchParams(href.query).toString()}`
      }
      {...props}
    />
  ),
}));

const { TripFinder } = await import('./TripFinder');

const NOW = new Date('2026-12-16T10:00:00Z');

function trip(id: string, title: string, start: string, over: Partial<TripSummary> = {}) {
  return {
    id,
    title: { default: title },
    startDate: `${start}T00:00:00.000Z`,
    endDate: `${start}T00:00:00.000Z`,
    timeZone: 'Europe/Stockholm',
    themeId: 'archipelago',
    mode: 'auto',
    status: 'planning',
    role: 'owner',
    ...over,
  } satisfies TripSummary;
}

const upcoming = [
  trip('a', 'Kick-off on Sandhamn', '2027-06-11', { destination: 'Sandhamn' }),
  trip('b', 'Board retreat', '2027-03-04', { role: 'member' }),
  trip('f', 'Christmas lunch', '2026-12-16', { status: 'live' }),
  trip('g', 'Spring fair', '2027-04-02'),
];
const old = [
  trip('c', 'Northern lights', '2026-02-01', { destination: 'Tromsø', status: 'archived' }),
  trip('d', 'Summer party', '2026-08-20', { status: 'wrapped' }),
  trip('e', 'Autumn walk', '2025-10-01', { role: 'member' }),
  trip('h', 'Kayak weekend', '2026-05-09'),
];

const renderFinder = (props: Partial<Parameters<typeof TripFinder>[0]> = {}) =>
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Europe/Stockholm">
      <TripFinder trips={[...upcoming, ...old]} view="upcoming" now={NOW} {...props} />
    </NextIntlClientProvider>,
  );

const cards = () =>
  screen
    .queryAllByRole('link')
    .map((l) => l.getAttribute('aria-label'))
    .filter(Boolean);
const announced = () => document.querySelector('[aria-live="polite"]')?.textContent;

describe('TripFinder', () => {
  it('Home lists the upcoming and current trips, soonest first, and no old ones', () => {
    renderFinder();
    expect(cards()).toEqual([
      'Open Christmas lunch',
      'Open Board retreat',
      'Open Spring fair',
      'Open Kick-off on Sandhamn',
    ]);
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('Old trips lists the trips that are over, newest first', () => {
    renderFinder({ view: 'ended' });
    expect(cards()).toEqual([
      'Open Summer party',
      'Open Kayak weekend',
      'Open Northern lights',
      'Open Autumn walk',
    ]);
  });

  it('points a search with nothing here to the other list, taking the words along', () => {
    renderFinder();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search your trips' }), {
      target: { value: 'tromso' },
    });
    expect(screen.getByRole('heading', { name: 'No trips match' })).toBeTruthy();
    expect(announced()).toBe('No trips match');
    expect(screen.getByRole('link', { name: 'Show 1 old trip' }).getAttribute('href')).toBe(
      '/trips/past?q=tromso',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(cards()).toHaveLength(4);
  });

  it('opens with a search brought from the other list, even with few trips', () => {
    renderFinder({
      view: 'ended',
      trips: [...upcoming, ...old.slice(0, 2)],
      initialQuery: 'tromso',
    });
    expect(
      (screen.getByRole('searchbox', { name: 'Search your trips' }) as HTMLInputElement).value,
    ).toBe('tromso');
    expect(cards()).toEqual(['Open Northern lights']);
    expect(announced()).toBe('1 trip matches');
  });

  it('filters by role, with no years among upcoming trips', () => {
    renderFinder();
    expect(screen.queryByRole('group', { name: 'Year' })).toBeNull();
    const roles = screen.getByRole('group', { name: 'Your role' });
    fireEvent.click(within(roles).getByRole('button', { name: 'Member' }));
    expect(cards()).toEqual(['Open Board retreat']);
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('narrows old trips to a year', () => {
    renderFinder({ view: 'ended' });
    const years = screen.getByRole('group', { name: 'Year' });
    expect(
      within(years)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['2026', '2025']);
    fireEvent.click(within(years).getByRole('button', { name: '2025' }));
    expect(cards()).toEqual(['Open Autumn walk']);
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(cards()).toHaveLength(4);
  });

  it('keeps search and filters away while a few trips fit on the screen', () => {
    renderFinder({ trips: upcoming.slice(0, 3) });
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Your role' })).toBeNull();
  });

  it('says when nothing is coming, and leads to the old trips', () => {
    renderFinder({ trips: old });
    expect(screen.getByRole('heading', { name: 'No upcoming trips' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See your 4 old trips' }).getAttribute('href')).toBe(
      '/trips/past',
    );
  });

  it('says when no trip is over yet', () => {
    renderFinder({ view: 'ended', trips: upcoming });
    expect(screen.getByRole('heading', { name: 'No old trips yet' })).toBeTruthy();
  });
});
