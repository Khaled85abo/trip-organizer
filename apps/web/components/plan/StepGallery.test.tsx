import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TimelineActivity } from '@/lib/parse/timeline';
import en from '@/messages/en.json';
import { FlavourNews } from './FlavourBoard';
import { LookPicker } from './LookPicker';
import { StepGallery } from './StepGallery';

let hearts: Record<string, number>;
vi.mock('@/lib/parse/playful', () => ({
  useTripWishes: () => ({ data: { hearts, mine: [], people: 2 } }),
}));

const step = (id: string, art: string, startAt: string) =>
  ({
    id,
    type: 'ticketed',
    title: { default: id },
    config: {},
    art,
    status: 'published',
    startAt,
    endAt: null,
    allDay: false,
  }) as unknown as TimelineActivity;
const kayak = step('Kayaking', 'kayak', '2027-06-18T12:00:00.000Z');

const show = (ui: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
const onPick = vi.fn();
const gallery = (
  <StepGallery
    open
    onOpenChange={() => undefined}
    trip={{
      id: 't',
      timeZone: 'UTC',
      startDate: '2027-06-18T00:00:00.000Z',
      destinationGeo: { lat: 59, lng: 18 },
    }}
    day="2027-06-18"
    dayLabel="Day 1"
    activities={[kayak]}
    onPick={onPick}
    onReuse={() => undefined}
  />
);

beforeEach(() => {
  hearts = { pizzaNight: 3 };
  onPick.mockClear();
});
afterEach(cleanup);

describe('the step gallery as a game', () => {
  it('deals three ideas with their reasons, and keeps the one that is kept', () => {
    show(gallery);
    const table = screen.getByRole('region', { name: en.steps.ideas.title });
    fireEvent.click(within(table).getAllByRole('button', { name: en.steps.ideas.roll })[0]!);
    const names = () =>
      within(table)
        .getAllByRole('button', { name: /on the table/ })
        .map((b) => b.getAttribute('aria-label')!.replace(/^Keep (.*) on the table$/, '$1'));
    expect(names()).toHaveLength(3);
    // What the group wishes for comes first, then what suits the day's last step.
    expect(names()[0]).toBe('Pizza night');
    expect(within(table).getByText('3 hearts from the group')).toBeTruthy();
    expect(within(table).getAllByText('Good after Kayaking').length).toBeGreaterThan(0);

    const before = names();
    fireEvent.click(within(table).getByRole('button', { name: /Keep Pizza night/ }));
    fireEvent.click(within(table).getAllByRole('button', { name: en.steps.ideas.again })[0]!);
    expect(names()[0]).toBe('Pizza night');
    expect(
      names()
        .slice(1)
        .some((n) => before.includes(n)),
    ).toBe(false);
    fireEvent.click(within(table).getByRole('button', { name: /^Pizza night/ }));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'pizzaNight' }));
  });

  it('shows the flavours the trip has, and opens one it misses', () => {
    show(gallery);
    const board = screen.getByRole('region', { name: /flavours/ });
    expect(within(board).getByText('1 of 7')).toBeTruthy();
    fireEvent.click(within(board).getByRole('button', { name: /^Wellbeing: not in the trip yet/ }));
    expect(screen.queryByRole('region', { name: en.steps.ideas.title })).toBeNull();
    expect(screen.getByRole('button', { name: /^Cold dip/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Pizza night/ })).toBeNull();
  });

  it('finds the examples it gives in the search field', () => {
    show(gallery);
    const search = screen.getByLabelText(en.steps.searchLabel);
    for (const [word, name] of [
      ['whales', /^Whale or dolphin/],
      ['pizza', /Pizza night/],
      ['mini golf', /^Mini golf/],
      ['kräftskiva', /^Crayfish party/],
    ] as const) {
      fireEvent.change(search, { target: { value: word } });
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });
});

describe('a new flavour', () => {
  it('is announced when a step brings it, not when the plan opens', () => {
    const news = (activities: TimelineActivity[]) => (
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        <FlavourNews activities={activities} />
      </NextIntlClientProvider>
    );
    const { rerender } = render(news([kayak]));
    expect(screen.getByRole('status').textContent).toBe('');
    rerender(news([kayak, step('Swim', 'kayak', '2027-06-19T12:00:00.000Z')]));
    expect(screen.getByRole('status').textContent).toBe('');
    rerender(news([kayak, step('Sauna', 'sauna', '2027-06-19T12:00:00.000Z')]));
    expect(screen.getByRole('status').textContent).toContain('New flavour: Wellbeing');
    expect(screen.getByRole('status').textContent).toContain('2 of 7');
  });
});

describe('the look picker', () => {
  it('starts with the family of the look, and has all of them one tap away', () => {
    const onChange = vi.fn();
    show(<LookPicker type="ticketed" config={{}} value="sauna" onChange={onChange} />);
    const looks = () => screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label'));
    expect(looks()[0]).toBe('Sauna');
    expect(looks()).toContain('Hot tub');
    expect(looks()).not.toContain('Pizza');
    fireEvent.click(screen.getByRole('button', { name: /^All \d+ looks/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Pizza' }));
    expect(onChange).toHaveBeenCalledWith('pizza');
  });
});
