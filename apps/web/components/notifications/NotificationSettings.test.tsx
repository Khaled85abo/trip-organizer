import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PushState } from '@/lib/pwa/push';
import en from '@/messages/en.json';

/**
 * The Notifications screen (docs/plans/web-push.md, section 3.4): what stops
 * this phone, turning it on, groups for phone and email, quiet hours, each
 * saved on the member's own record without undoing the one before.
 */
let stored: Record<string, unknown> = {};
const saves: Record<string, unknown>[] = [];
let refuseNext = false;
vi.mock('@/lib/parse/client', () => ({
  loadParse: async () => ({
    User: { me: async () => ({ get: (key: string) => (key === 'prefs' ? stored : undefined) }) },
  }),
}));
// Saves go to the server's `users/<id>` route, as the app sends them.
vi.mock('@/lib/parse/account', () => ({
  saveMyAccount: async (
    session: { userId: string },
    fields: { prefs: Record<string, unknown> },
  ) => {
    expect(session.userId).toBe('u1');
    await new Promise((r) => setTimeout(r, 5));
    if (refuseNext) {
      refuseNext = false;
      throw Object.assign(new Error('Refused'), { code: 142 });
    }
    saves.push(fields.prefs);
    stored = fields.prefs;
  },
}));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 'r:t', userId: 'u1' }),
}));
const phone = {
  state: 'off' as PushState | null,
  available: true as boolean | null,
  turnOn: vi.fn(async () => {}),
  turnOff: vi.fn(async () => {}),
  test: vi.fn(async () => true),
};
vi.mock('@/lib/pwa/usePush', () => ({
  usePhoneNotifications: () => ({ ...phone, busy: false, error: null }),
}));

const { NotificationSettings } = await import('./NotificationSettings');

function show() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={en}>
        <NotificationSettings />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  stored = { mode: 'dark' };
  saves.length = 0;
  refuseNext = false;
  phone.state = 'off';
  phone.available = true;
  vi.clearAllMocks();
});

describe('the Notifications screen', () => {
  it('says what stops this phone, and turns it on from the switch', async () => {
    for (const [state, text] of [
      ['blocked', /blocked for this app in the browser/],
      ['install-first', /add the app to your Home Screen first/],
      ['unsupported', /cannot show the app’s notifications/],
      ['production-only', /not in development/],
    ] as const) {
      phone.state = state;
      const { unmount } = show();
      expect(await screen.findByText(text)).toBeTruthy();
      expect(screen.queryByRole('switch', { name: 'Notifications on this phone' })).toBeNull();
      unmount();
    }
    phone.available = false;
    phone.state = 'off';
    const { unmount } = show();
    expect(await screen.findByText(/not set up on this server yet/)).toBeTruthy();
    unmount();

    phone.available = true;
    show();
    fireEvent.click(await screen.findByRole('switch', { name: 'Notifications on this phone' }));
    expect(phone.turnOn).toHaveBeenCalledOnce();
  });

  it('offers a test once on, and says how it went', async () => {
    phone.state = 'on';
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Send a test' }));
    expect(await screen.findByText('Sent. It should arrive in a moment.')).toBeTruthy();
  });

  it('saves each group’s switches in order, keeping the rest of the settings', async () => {
    show();
    const plan = await screen.findByRole('button', { name: 'Changes to the plan: Phone' });
    await waitFor(() => expect(plan.hasAttribute('disabled')).toBe(false));
    expect(plan.getAttribute('aria-pressed')).toBe('true');
    // Two quick taps: neither undoes the other.
    fireEvent.click(plan);
    fireEvent.click(screen.getByRole('button', { name: 'Messages: Email' }));
    await waitFor(() => expect(saves).toHaveLength(2));
    expect(stored).toEqual({
      mode: 'dark',
      notify: { plan: { push: false }, chat: { email: false } },
    });
    expect(plan.getAttribute('aria-pressed')).toBe('false');
    // Why some news never buzzes, said where the switches are.
    expect(screen.getByText(/only gets what needs you soon/)).toBeTruthy();
    // Safety and help has no switch for the phone.
    expect(screen.queryByRole('button', { name: 'Safety and help: Phone' })).toBeNull();
    expect(screen.getByText('Phone: always')).toBeTruthy();
  });

  it('turns all email off, which greys out each group’s email', async () => {
    show();
    const email = await screen.findByRole('switch', { name: 'Email notifications' });
    await waitFor(() => expect(email.hasAttribute('disabled')).toBe(false));
    fireEvent.click(email);
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(stored).toMatchObject({ emailNotifications: false });
    expect(screen.getByRole('button', { name: 'Reminders: Email' }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('sets quiet hours: on by default from 22:00 to 07:00', async () => {
    show();
    const card = (await screen.findByRole('heading', { name: 'Quiet hours' })).closest('section')!;
    const quiet = within(card).getByRole('switch', { name: 'Keep phones quiet' });
    await waitFor(() => expect(quiet.hasAttribute('disabled')).toBe(false));
    expect(quiet.getAttribute('aria-checked')).toBe('true');
    const from = within(card).getByLabelText('From') as HTMLInputElement;
    expect(from.value).toBe('22:00');
    // Typing does not save at every keystroke; leaving the field does.
    fireEvent.change(from, { target: { value: '23:30' } });
    expect(saves).toHaveLength(0);
    fireEvent.blur(from);
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(stored).toMatchObject({ quietHours: { on: true, from: '23:30', to: '07:00' } });
    fireEvent.click(quiet);
    await waitFor(() => expect(saves).toHaveLength(2));
    expect(stored).toMatchObject({ quietHours: { on: false, from: '23:30', to: '07:00' } });
  });

  it('says so when a group’s save is refused, and shows what is stored', async () => {
    show();
    const reminders = await screen.findByRole('button', { name: 'Reminders: Phone' });
    await waitFor(() => expect(reminders.hasAttribute('disabled')).toBe(false));
    refuseNext = true;
    fireEvent.click(reminders);
    expect(await screen.findByText('Your change could not be saved. Try again.')).toBeTruthy();
    await waitFor(() => expect(reminders.getAttribute('aria-pressed')).toBe('true'));
    expect(saves).toHaveLength(0);
  });
});
