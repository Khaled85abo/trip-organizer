import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { TripFootprint } from '@trip-organizer/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '@/messages/en.json';
import { Footprint } from './Footprint';

let data: TripFootprint;
const saved = vi.fn();
vi.mock('@/lib/parse/prepared', () => ({ useFootprint: () => ({ data }) }));
vi.mock('@/lib/parse/timeline', () => ({
  useTimeline: () => ({
    data: {
      trip: { id: 't1', title: { default: 'Kick-off' }, timeZone: 'Europe/Stockholm' },
      me: { isOrganizer: true },
    },
  }),
}));
vi.mock('@/lib/download', () => ({ downloadText: (...args: unknown[]) => saved(...args) }));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
afterEach(cleanup);

const show = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <Footprint tripId="t1" />
    </NextIntlClientProvider>,
  );

describe('the footprint page', () => {
  it('adds the legs up, says what is missing, and saves a file', () => {
    data = {
      people: 40,
      legs: [
        {
          activityId: 'a1',
          title: { default: 'To Gothenburg' },
          startAt: '2027-06-18T07:00:00.000Z',
          from: 'Stockholm',
          to: 'Gothenburg',
          meters: 476_000,
          undecided: 2,
          ways: [
            { way: 'group', mode: 'coach', people: 38, kg: 1200 },
            { way: 'own', mode: null, people: 2, kg: null },
          ],
        },
      ],
    };
    show();
    expect(screen.getAllByText('1.2 t CO₂e')).toHaveLength(2);
    expect(screen.getByText('About 30 kg CO₂e per person, for 40 travellers')).toBeTruthy();
    expect(screen.getByText(/1 leg is missing from the total/)).toBeTruthy();
    expect(screen.getByText('No estimate')).toBeTruthy();
    expect(screen.getByText(/2 people have not chosen yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save as CSV' }));
    const [name, csv] = saved.mock.calls[0]! as [string, string];
    expect(name).toBe('Kick-off-CO2e.csv');
    expect(csv).toContain(
      '2027-06-18,To Gothenburg,Stockholm,Gothenburg,476.0,Group transport (Coach),38,1200.0',
    );
    expect(csv).toContain('Total,,,,,,40,1200.0');
  });

  it('says what to add when there is nothing to count', () => {
    data = { people: 3, legs: [] };
    show();
    expect(screen.getByText('No transport in the plan yet')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
