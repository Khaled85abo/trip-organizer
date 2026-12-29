import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '@/messages/en.json';
import { MoodCard } from './MoodCard';

const mood = vi.hoisted(() => ({ current: {} as unknown }));
const answer = vi.hoisted(() => ({ mutate: vi.fn(), state: {} as object }));
vi.mock('@/lib/parse/quietHelpers', () => ({
  useMood: () => ({ data: mood.current }),
  moodKey: () => ['mood'],
}));
vi.mock('@/lib/parse/cloud', () => ({
  errorKey: () => 'errors.GENERIC',
  useCloud: () => ({ mutate: answer.mutate, ...answer.state }),
}));

const show = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <MoodCard tripId="t1" memberId="me" />
    </NextIntlClientProvider>,
  );
const ask = { id: 'a1', askedBy: 'olivia', askedByName: 'Olivia', closesAt: '' };

describe('How are you holding up?', () => {
  beforeEach(() => {
    answer.mutate.mockClear();
    answer.state = {};
  });
  afterEach(cleanup);

  it('sends one face, and the wish to talk, only once a face is chosen', async () => {
    mood.current = { ask, answered: false };
    show();
    const send = screen.getByRole('button', { name: 'Send' });
    expect(send).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('radio', { name: 'Tired' }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(send);
    await waitFor(() =>
      expect(answer.mutate).toHaveBeenCalledWith({ askId: 'a1', mood: 'tired', talk: true }),
    );
  });

  it('is not shown to who asked, once answered, or while nothing is asked', () => {
    for (const data of [
      { ask: { ...ask, askedBy: 'me' }, answered: false },
      { ask, answered: true },
      { ask: null, answered: false },
      undefined,
    ]) {
      mood.current = data;
      const { container } = show();
      expect(container.textContent).toBe('');
      cleanup();
    }
  });
});
