import { QueryClient, QueryClientProvider, useMutation } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EarlierMenu, EarlierPartner, StepNote } from '@trip-organizer/shared';
import en from '../../messages/en.json';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';
import { EarlierMenus } from './EarlierMenus';
import { EarlierPartners } from './EarlierPartners';
import { EarlierNotes, NextTimeCard } from './StepNotes';

const cloud = vi.hoisted(() => vi.fn());
vi.mock('@/lib/parse/cloud', async (original) => ({
  ...(await original<object>()),
  cloud,
  useCloud: (name: string) => useCloudLike(name),
}));
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 'r:test' }),
}));
/** The real one, with the stand-in above. */
function useCloudLike(name: string) {
  return useMutation({ mutationFn: (params: object) => cloud(name, params) as Promise<unknown> });
}

const now = new Date('2026-05-02T12:00:00Z');
const partner = (name: string): EarlierPartner => ({
  partnerId: name,
  name,
  type: 'restaurant',
  contact: { email: 'krog@example.test' },
  locale: 'sv',
  trips: 2,
  lastAt: '2025-05-02T10:00:00.000Z',
  lastFor: { default: 'Lunch' },
});
const menu = (name: string, dish: string): EarlierMenu => ({
  activityId: name,
  name,
  at: '2025-05-02T10:00:00.000Z',
  trip: { default: 'Kick-off' },
  mealKind: 'lunch',
  courses: [
    {
      id: 'main',
      title: { default: 'Main' },
      dishes: [{ id: 'd', name: { default: dish }, allergens: ['fish'], diets: [] }],
    },
  ],
});
const note: StepNote = {
  activityId: 'old',
  text: 'Book the 10:00 slot',
  at: '2025-05-02T10:00:00.000Z',
  title: { default: 'Lunch' },
  trip: { default: 'Kick-off' },
  place: { name: 'Krog Ankaret' },
};
const answers: Record<string, unknown> = {};

function show(children: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC" now={now}>
      <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  cleanup();
  cloud.mockReset();
  cloud.mockImplementation(async (name: string) => answers[name] ?? {});
});

describe('what earlier trips remember', () => {
  it('adds a partner of an earlier trip with its contact', async () => {
    answers.partnersFromBefore = [partner('Krog Ankaret')];
    show(<EarlierPartners tripId="t1" />);
    expect(await screen.findByText(/Last: Lunch, May 2025/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add Krog Ankaret' }));
    expect(await screen.findByText(/Krog Ankaret is in this trip now/)).toBeTruthy();
    expect(cloud).toHaveBeenCalledWith('savePartner', {
      tripId: 't1',
      name: 'Krog Ankaret',
      type: 'restaurant',
      contact: { email: 'krog@example.test' },
      locale: 'sv',
    });
  });

  it('shows nothing when there is nobody from before', async () => {
    answers.partnersFromBefore = [];
    const { container } = show(<EarlierPartners tripId="t1" />);
    await waitFor(() => expect(cloud).toHaveBeenCalled());
    expect(container.childElementCount).toBe(0);
  });

  it('puts the same restaurant’s menu first, and asks to check what it filled in', async () => {
    answers.menusFromBefore = [menu('Krog Fyren', 'Pike'), menu('Krog Ankaret', 'Char')];
    const picked = vi.fn();
    const props = { tripId: 't1', restaurant: 'krog ankaret', onPick: picked };
    const client = new QueryClient();
    const page = (empty: boolean) => (
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC" now={now}>
        <QueryClientProvider client={client}>
          <EarlierMenus {...props} empty={empty} />
        </QueryClientProvider>
      </NextIntlClientProvider>
    );
    const { rerender } = render(page(true));
    fireEvent.click(await screen.findByRole('button', { name: /earlier menu/ }));
    const rows = screen.getAllByRole('button', { name: /^Use the menu/ });
    expect(rows[0]!.textContent).toContain('Char');
    fireEvent.click(rows[0]!);
    expect(picked).toHaveBeenCalledWith(menu('Krog Ankaret', 'Char').courses);
    rerender(page(false));
    expect(screen.getByText(/Check it with the restaurant/)).toBeTruthy();
  });

  it('shows the note where the same place is planned, not elsewhere', async () => {
    answers.notesFromBefore = [note];
    const step = (name: string) => ({ type: 'meal', location: { name }, config: {} });
    show(<EarlierNotes tripId="t1" step={step('krog ankaret')} />);
    expect(await screen.findByText('Book the 10:00 slot')).toBeTruthy();
    expect(screen.getByText('Lunch · Kick-off · May 2, 2025')).toBeTruthy();
    show(<EarlierNotes tripId="t1" step={step('Krog Fyren')} />);
    expect(screen.getAllByText('Book the 10:00 slot')).toHaveLength(1);
  });

  it('is written by an organizer once the step has begun', async () => {
    answers.notesFromBefore = [];
    const activity = (startAt: string) =>
      ({ id: 'a1', type: 'meal', startAt }) as unknown as TimelineActivity;
    const timeline = (isOrganizer: boolean) =>
      ({ trip: { id: 't1' }, me: { isOrganizer } }) as unknown as Timeline;
    const { unmount } = show(
      <>
        <NextTimeCard timeline={timeline(true)} activity={activity('2026-05-03T10:00:00Z')} />
        <NextTimeCard timeline={timeline(false)} activity={activity('2026-05-01T10:00:00Z')} />
      </>,
    );
    expect(cloud).not.toHaveBeenCalled();
    unmount();
    show(<NextTimeCard timeline={timeline(true)} activity={activity('2026-05-01T10:00:00Z')} />);
    fireEvent.click(await screen.findByRole('button', { name: /note for next time/ }));
    fireEvent.change(screen.getByLabelText('What to remember'), {
      target: { value: 'Ask for the terrace' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(cloud).toHaveBeenCalledWith('saveStepNote', {
        activityId: 'a1',
        text: 'Ask for the terrace',
      }),
    );
  });
});
