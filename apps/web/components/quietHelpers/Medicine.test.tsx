import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '@/messages/en.json';
import type { Timeline } from '@/lib/parse/timeline';
import { MedicineScreen } from './Medicine';
import { MedicineCard } from './MedicineCard';

const timeline = {
  trip: {
    id: 't1',
    startDate: '2027-05-10T15:00:00Z',
    endDate: '2027-05-12T15:00:00Z',
    timeZone: 'Asia/Tokyo',
  },
  me: { userId: 'u1', memberId: 'm1' },
  activities: [
    {
      id: 'dinner',
      type: 'meal',
      title: { default: 'Dinner by the river' },
      startAt: '2027-05-11T10:30:00Z',
      endAt: null,
      allDay: false,
      participation: 'everyone',
      config: { mealKind: 'dinner' },
      status: 'planned',
    },
  ],
  actions: [],
  responses: [],
  choices: [],
  pods: [],
  changes: [],
  skips: [],
} as unknown as Timeline;
vi.mock('@/lib/parse/timeline', () => ({
  useTimeline: () => ({ data: timeline, isPending: false }),
}));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const KEY = 'to_medicine:u1:t1';
const keep = (items: object[], done = {}) =>
  localStorage.setItem(KEY, JSON.stringify({ home: 'Europe/Stockholm', items, done }));
const withDinner = {
  id: 'i1',
  name: 'Insulin',
  when: { kind: 'meal', meal: 'dinner', time: '18:00' },
};
const show = (what: React.ReactNode) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      {what}
    </NextIntlClientProvider>,
  );

describe('Medication', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date('2027-05-11T10:14:00Z') });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows on My Trip from 15 minutes before the meal until it is answered', () => {
    keep([withDinner]);
    const { container } = show(<MedicineCard timeline={timeline} />);
    expect(container.textContent).toBe('');
    act(() => void vi.advanceTimersByTime(90_000));
    expect(screen.getByText('Time for your medicine')).toBeTruthy();
    expect(screen.getByText(/7:30.PM, with Dinner by the river/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Insulin: taken' }));
    expect(container.textContent).toBe('');
    expect(JSON.parse(localStorage.getItem(KEY)!).done).toEqual({ 'i1:2027-05-11': 'taken' });
  });

  it('takes a reminder at home time and says what that is there', () => {
    keep([]);
    show(<MedicineScreen tripId="t1" />);
    expect(screen.getByText(/cannot ring while it is closed/)).toBeTruthy();
    expect(screen.getByText(/Ask your doctor or pharmacist/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add a reminder' }));
    const form = within(screen.getByRole('dialog'));
    fireEvent.change(form.getByLabelText('What to take'), { target: { value: 'Thyroxine' } });
    fireEvent.click(form.getByRole('radio', { name: 'Home time' }));
    fireEvent.change(form.getByLabelText('Time'), { target: { value: '20:00' } });
    expect(form.getByText(/8:00.PM at home is 3:00.AM there, the next day/)).toBeTruthy();
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    const kept = JSON.parse(localStorage.getItem(KEY)!);
    expect(kept.items).toMatchObject([
      { name: 'Thyroxine', when: { kind: 'home', time: '20:00' } },
    ]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('never passes unreadable reminders off as none', () => {
    localStorage.setItem(KEY, '{broken');
    show(<MedicineScreen tripId="t1" />);
    expect(screen.getByRole('alert').textContent).toMatch(/could not be read/);
    fireEvent.click(screen.getByRole('button', { name: 'Start again' }));
    expect(screen.getByText('No reminders yet')).toBeTruthy();
  });
});
