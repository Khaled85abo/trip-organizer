import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CloudModule from '@/lib/parse/cloud';
import en from '@/messages/en.json';
import { EmailCodeSignIn } from './EmailCodeSignIn';

const cloud = vi.fn();
const startSession = vi.fn();
vi.mock('@/lib/parse/cloud', async (importOriginal) => ({
  ...(await importOriginal<typeof CloudModule>()),
  cloud: (...args: unknown[]) => cloud(...args),
}));
vi.mock('@/lib/auth/actions', () => ({
  startSession: (...args: unknown[]) => startSession(...args),
  saveMyName: vi.fn(),
}));

const session = { sessionToken: 'r:0123456789abcdef0123', displayName: 'Olle' };

function renderForm(props: Partial<Parameters<typeof EmailCodeSignIn>[0]> = {}) {
  const onSignedIn = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <EmailCodeSignIn locale="en" onSignedIn={onSignedIn} {...props} />
    </NextIntlClientProvider>,
  );
  return onSignedIn;
}

describe('development sign-in', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'development');
    cloud.mockReset();
    startSession.mockReset().mockResolvedValue({ error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('signs in as a seeded account in one tap, without a code', async () => {
    cloud.mockResolvedValue(session);
    const onSignedIn = renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Organizer' }));
    await waitFor(() => expect(onSignedIn).toHaveBeenCalled());
    expect(cloud).toHaveBeenCalledWith('devSignIn', {
      email: 'organizer@example.test',
      locale: 'en',
    });
    expect(startSession).toHaveBeenCalledWith(session.sessionToken);
  });

  it('signs in as the typed address, and asks a new account for its name', async () => {
    cloud.mockResolvedValue({ ...session, displayName: null });
    const onSignedIn = renderForm();
    expect(screen.getByRole('button', { name: en.signIn.dev.typeAddress })).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.change(screen.getByLabelText(en.signIn.email), {
      target: { value: 'New@Example.test' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in as New@Example.test' }));
    expect(await screen.findByText(en.signIn.nameTitle)).toBeTruthy();
    expect(cloud).toHaveBeenCalledWith('devSignIn', { email: 'New@Example.test', locale: 'en' });
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it('skips the code of an invitation when no email could be sent', async () => {
    cloud.mockImplementation(async (name: string) => {
      if (name === 'requestSignInCode') throw Object.assign(new Error('mail'), { code: 1 });
      return session;
    });
    const onSignedIn = renderForm({ initialEmail: 'guest@example.test', sendOnStart: true });
    fireEvent.click(await screen.findByRole('button', { name: en.signIn.dev.skipCode }));
    await waitFor(() => expect(onSignedIn).toHaveBeenCalled());
    expect(cloud).toHaveBeenLastCalledWith('devSignIn', {
      email: 'guest@example.test',
      locale: 'en',
    });
  });

  it('says how to turn it on when the server has it off', async () => {
    cloud.mockRejectedValue(
      Object.assign(new Error('Invalid function: "devSignIn"'), { code: 141 }),
    );
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Member 1' }));
    expect(await screen.findByText(en.signIn.dev.off)).toBeTruthy();
    expect(startSession).not.toHaveBeenCalled();
  });

  it('is not there outside development', () => {
    vi.stubEnv('NODE_ENV', 'production');
    renderForm();
    expect(screen.queryByRole('group', { name: en.signIn.dev.title })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Organizer' })).toBeNull();
  });
});
