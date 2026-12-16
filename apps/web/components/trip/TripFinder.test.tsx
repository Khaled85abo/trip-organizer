import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TripSummary } from '@/lib/parse/trips';
import en from '@/messages/en.json';

vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }), Link: 'a' }));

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

const trips: TripSummary[] = [
  trip('a', 'Kick-off on Sandhamn', '2027-06-11', { destination: 'Sandhamn' }),
  trip('b', 'Board retreat', '2027-03-04', { role: 'member' }),
  trip('c', 'Northern lights', '2026-02-01', { destination: 'Tromsø', status: 'archived' }),
  trip('d', 'Summer party', '2026-08-20', { status: 'wrapped' }),
  trip('e', 'Autumn walk', '2025-10-01', { role: 'member' }),
];

const renderFinder = (props: Partial<Parameters<typeof TripFinder>[0]> = {}) =>
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Europe/Stockholm">
      <TripFinder trips={trips} now={NOW} {...props} />
    </NextIntlClientProvider>,
  );

const cards = () => screen.queryAllByRole('link').map((l) => l.getAttribute('aria-label'));

afterEach(() => window.history.replaceState(null, '', '/en/trips'));

describe('TripFinder', () => {
  it('shows upcoming trips first, with ended trips in a tab of their own', () => {
    renderFinder();
    const upcoming = screen.getByRole('tab', { name: 'Upcoming 2' });
    expect(upcoming.getAttribute('aria-selected')).toBe('true');
    expect(cards()).toEqual(['Open Board retreat', 'Open Kick-off on Sandhamn']);
    expect(screen.getByRole('tabpanel', { name: 'Upcoming 2' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Ended 3' }));
    expect(cards()).toEqual(['Open Summer party', 'Open Northern lights', 'Open Autumn walk']);
    expect(screen.getByText('Trips that are over stay here, with their photos and videos.'));
    // Back from a trip returns to the ended trips.
    expect(window.location.search).toBe('?view=ended');
  });

  it('moves between the tabs with the arrow keys', () => {
    renderFinder();
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Upcoming 2' }), { key: 'ArrowRight' });
    const ended = screen.getByRole('tab', { name: 'Ended 3' });
    expect(ended.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(ended);
  });

  it('opens on the view in the address, and on ended trips when nothing is coming', () => {
    renderFinder({ requested: 'ended' });
    expect(screen.getByRole('tab', { name: 'Ended 3' }).getAttribute('aria-selected')).toBe('true');
  });

  it('has no tabs before any trip has ended', () => {
    renderFinder({ trips: trips.slice(0, 2) });
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(cards()).toHaveLength(2);
  });

  it('searches names and places across both tabs, and offers the tab with the match', () => {
    renderFinder();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search your trips' }), {
      target: { value: 'tromso' },
    });
    expect(screen.getByRole('tab', { name: 'Upcoming 0' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'No trips match' })).toBeTruthy();
    const announced = () => document.querySelector('[aria-live="polite"]')?.textContent;
    expect(announced()).toBe('No trips match');

    fireEvent.click(screen.getByRole('button', { name: 'Show 1 ended trip' }));
    expect(screen.getByRole('tab', { name: 'Ended 1' }).getAttribute('aria-selected')).toBe('true');
    expect(cards()).toEqual(['Open Northern lights']);
    expect(announced()).toBe('1 trip matches');

    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }));
    expect(cards()).toHaveLength(3);
  });

  it('filters by role everywhere and by year among ended trips', () => {
    renderFinder();
    const roles = screen.getByRole('group', { name: 'Your role' });
    expect(
      within(roles)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Organizer', 'Member']);
    // Years are for ended trips only.
    expect(screen.queryByRole('group', { name: 'Year' })).toBeNull();

    fireEvent.click(within(roles).getByRole('button', { name: 'Member' }));
    expect(cards()).toEqual(['Open Board retreat']);
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(screen.getByRole('tab', { name: 'Ended 1' }));
    expect(cards()).toEqual(['Open Autumn walk']);
    const years = screen.getByRole('group', { name: 'Year' });
    fireEvent.click(within(roles).getByRole('button', { name: 'Member' }));
    fireEvent.click(within(years).getByRole('button', { name: '2026' }));
    expect(cards()).toEqual(['Open Summer party', 'Open Northern lights']);
    // The year leaves upcoming trips alone.
    expect(screen.getByRole('tab', { name: 'Upcoming 2' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(cards()).toHaveLength(3);
  });

  it('keeps search and filters away while a few trips fit on the screen', () => {
    renderFinder({ trips: trips.slice(1, 4) });
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Your role' })).toBeNull();
    expect(screen.getByRole('tablist')).toBeTruthy();
  });
});
