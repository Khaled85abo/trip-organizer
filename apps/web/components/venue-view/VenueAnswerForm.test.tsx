import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VenueView } from '@trip-organizer/shared';
import messages from '@/messages/en.json';
import { VenueAnswerForm } from './VenueAnswerForm';

const answer = vi.hoisted(() => vi.fn());
vi.mock('@/lib/venue/actions', () => ({ answerVenue: answer }));

const view: VenueView = {
  venue: 'Sjökrogen',
  title: 'Lunch by the harbour',
  startAt: '2027-06-18T10:30:00.000Z',
  timeZone: 'Europe/Stockholm',
  people: 24,
  budget: { amount: 250, currency: 'SEK' },
  wishes: 'A table outside',
  meal: true,
  needs: {
    diets: [{ diet: 'vegan', count: 3 }],
    allergies: [{ code: 'tree_nuts', severe: true, count: 1 }],
    intolerances: [],
    alcoholFree: 2,
    access: [{ need: 'wheelchair', count: 1 }],
    notShared: 4,
  },
  contact: { name: 'Sara', phone: '+46 70 123 45 67' },
  closesAt: '2027-06-25T10:30:00.000Z',
  state: 'open',
  answer: null,
};
const show = (part: Partial<VenueView> = {}) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <VenueAnswerForm token="x" initial={{ ...view, ...part }} />
    </NextIntlClientProvider>,
  );
const send = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

describe('a venue’s answer', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    answer.mockReset();
    answer.mockImplementation(async (_token: string, given: VenueView['answer']) => ({
      ok: true,
      view: { ...view, answer: given },
    }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows the request in the trip’s own time, and the needs as numbers', () => {
    show();
    expect(screen.getByText(/Friday, June 18, 2027 at 12:30/)).toBeTruthy();
    expect(screen.getByText(/^Tree nuts/)).toBeTruthy();
    expect(screen.getByText('Vegan')).toBeTruthy();
    expect(screen.getByText(/4 people have not shared any needs here/)).toBeTruthy();
  });

  it('adds up the price, sends, and lets the answer be changed', async () => {
    show();
    fireEvent.change(screen.getByLabelText(/Price per person/), { target: { value: '230,50' } });
    expect(screen.getByText(/5,532 for the whole group/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/A message/), { target: { value: 'Welcome!' } });
    await send('Send the answer');
    expect(answer).toHaveBeenCalledWith('x', {
      can: true,
      price: { amount: 230.5, currency: 'SEK' },
      courses: [],
      message: 'Welcome!',
    });
    expect(screen.getByText('Thank you. Your answer has arrived.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Sorry, we cannot' }));
    await send('Change the answer');
    // A no carries no price.
    expect(answer).toHaveBeenLastCalledWith('x', { can: false, courses: [], message: 'Welcome!' });
  });

  it('takes no answer once it is decided', () => {
    show({ state: 'closed', needs: null, wishes: '' });
    expect(screen.getByText(/This question is closed/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send the answer' })).toBeNull();
  });
});
