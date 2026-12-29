import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import en from '@/messages/en.json';

let safety: {
  open: { id: string; startedBy: string; startedByName: string; message: string | null } | null;
  answers: { memberId: string; answer: string }[];
};
const mutate = vi.fn(
  (_params: unknown, opts?: { onSuccess?: () => void; onSettled?: () => void }) => {
    opts?.onSuccess?.();
    opts?.onSettled?.();
  },
);
vi.mock('@/lib/parse/companions', () => ({
  safetyKey: (tripId: string) => ['trip', tripId, 'safety'],
  useSafety: () => ({ data: safety }),
}));
vi.mock('@/lib/parse/timeline', () => ({
  useTimeline: () => ({ data: { me: { memberId: 'me' } } }),
}));
vi.mock('@/lib/parse/cloud', () => ({
  useCloud: () => ({ mutate, isPending: false, error: null }),
  errorKey: () => 'errors.GENERIC',
}));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: { href: string }) => <a href={href} {...props} />,
}));

const { SafetyPrompt } = await import('./SafetyPrompt');

const show = () =>
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <SafetyPrompt tripId="t1" />
    </NextIntlClientProvider>,
  );

describe('SafetyPrompt', () => {
  beforeEach(() => mutate.mockClear());

  it('shows nothing without an open check, to the one who started it, or once answered', () => {
    safety = { open: null, answers: [] };
    show();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    safety = {
      open: { id: 'c1', startedBy: 'me', startedByName: 'Maria', message: null },
      answers: [],
    };
    show();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    safety = {
      open: { id: 'c1', startedBy: 'g1', startedByName: 'Maria', message: null },
      answers: [{ memberId: 'me', answer: 'safe' }],
    };
    show();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('asks full screen and answers “I’m safe”', async () => {
    safety = {
      open: { id: 'c1', startedBy: 'g1', startedByName: 'Maria', message: 'Fire near the hotel' },
      answers: [],
    };
    show();
    const dialog = screen.getByRole('alertdialog', { name: 'Are you safe?' });
    expect(dialog.textContent).toContain('Fire near the hotel');
    fireEvent.click(screen.getByRole('button', { name: 'I’m safe' }));
    await waitFor(() => expect(mutate).toHaveBeenCalled());
    expect(mutate.mock.calls[0]![0]).toEqual({ checkId: 'c1', answer: 'safe' });
  });

  it('sends the location with “I need help” when the phone gives it', async () => {
    safety = {
      open: { id: 'c1', startedBy: 'g1', startedByName: 'Maria', message: null },
      answers: [],
    };
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (ok: (p: unknown) => void) =>
          ok({ coords: { latitude: 33.5, longitude: 36.3, accuracy: 12 } }),
      },
    });
    show();
    fireEvent.click(screen.getByRole('button', { name: 'I need help' }));
    await waitFor(() => expect(mutate).toHaveBeenCalled());
    expect(mutate.mock.calls[0]![0]).toEqual({
      checkId: 'c1',
      answer: 'help',
      location: { lat: 33.5, lng: 36.3, accuracy: 12 },
    });
    expect(await screen.findByRole('alertdialog', { name: 'Help is coming' })).toBeTruthy();
  });

  it('sends one answer however often it is tapped while the location is found', async () => {
    safety = {
      open: { id: 'c1', startedBy: 'g1', startedByName: 'Maria', message: null },
      answers: [],
    };
    let give: ((p: unknown) => void) | undefined;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (ok: (p: unknown) => void) => (give = ok) },
    });
    show();
    fireEvent.click(screen.getByRole('button', { name: 'I need help' }));
    fireEvent.click(screen.getByRole('button', { name: 'I need help' }));
    fireEvent.click(screen.getByRole('button', { name: 'I’m safe' }));
    give?.({ coords: { latitude: 1, longitude: 2, accuracy: 3 } });
    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1));
    expect((mutate.mock.calls[0]![0] as { answer: string }).answer).toBe('help');
  });
});
