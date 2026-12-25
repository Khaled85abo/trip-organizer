'use client';

import {
  maskEmail,
  SIGN_IN_CODE_LENGTH,
  SIGN_IN_CODE_RESEND_SECONDS,
  SIGN_IN_CODE_TTL_MINUTES,
  toLanguage,
} from '@trip-organizer/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { saveMyName, startSession } from '@/lib/auth/actions';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { DevSignIn } from './DevSignIn';

type Step = 'email' | 'code' | 'name';
type SignedIn = { sessionToken: string; displayName: string | null };

/** Development sign-in is missing when the server has it off (or is not in development). */
function devErrorKey(err: unknown): string {
  const { code, message } = (err ?? {}) as { code?: number; message?: string };
  return code === 141 && message?.includes('devSignIn') ? 'signIn.dev.off' : errorKey(err);
}

/**
 * Sign-in with a code sent by email (docs/06-architecture.md#authentication):
 * the address, then the 6-digit code, then, for a new account, a name. The
 * code is typed into the app rather than opened as a link, so it also works
 * in an installed PWA, which on iOS does not share the mail app's cookies.
 *
 * The browser asks Parse directly (so Parse's per-network limits see the
 * member's own address), then hands the Parse session to the server, which
 * checks it and keeps it in the app's cookie.
 *
 * In development a panel signs in without the code (DevSignIn), as long as
 * no email service delivers codes.
 */
export function EmailCodeSignIn({
  locale,
  initialEmail,
  sendOnStart,
  headingLevel = 'h1',
  intro,
  submitLabel,
  onSignedIn,
}: {
  locale: string;
  initialEmail?: string;
  /** Skip the address step and send the code to `initialEmail` (an invitation). */
  sendOnStart?: boolean;
  headingLevel?: 'h1' | 'h2';
  /** Shown above the address field. */
  intro?: ReactNode;
  /** The code step's button ("Sign in", "Join the trip"). */
  submitLabel?: string;
  /** Runs once the member is signed in and named. */
  onSignedIn: () => Promise<void> | void;
}) {
  const t = useTranslations('signIn');
  const tr = useTranslations();
  // An invitation sends at once: the member sees where the code went while it travels.
  const [step, setStep] = useState<Step>(sendOnStart && initialEmail ? 'code' : 'email');
  const [email, setEmail] = useState(initialEmail ?? '');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  // 'done': signed in and on the way out; the form stays disabled while the page changes.
  const [pending, setPending] = useState<'send' | 'verify' | 'name' | 'done' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);
  const started = useRef(false);
  const Heading = headingLevel;
  const emailLocale = toLanguage(locale);

  // A second's tick only while the "send a new code" button waits.
  useEffect(() => {
    if (step !== 'code') return;
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= resendAt) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [step, resendAt]);
  const waitSeconds = Math.max(0, Math.ceil((resendAt - (now || resendAt)) / 1000));

  async function send(address: string, again = false) {
    setPending('send');
    setError(null);
    setNotice(null);
    try {
      await cloud('requestSignInCode', { email: address, locale: emailLocale });
      setEmail(address.trim().toLowerCase());
      setCode('');
      setStep('code');
      setResendAt(Date.now() + SIGN_IN_CODE_RESEND_SECONDS * 1000);
      setNow(Date.now());
      if (again) setNotice(t('resent'));
    } catch (err) {
      setError(errorKey(err));
    } finally {
      setPending(null);
    }
  }

  useEffect(() => {
    if (sendOnStart && initialEmail && !started.current) {
      started.current = true;
      void send(initialEmail);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  /** The Parse session becomes the app's cookie; a new account names itself first. */
  async function finish(result: SignedIn): Promise<boolean> {
    const session = await startSession(result.sessionToken);
    if (session.error) {
      setError(`errors.${session.error}`);
      return false;
    }
    if (!result.displayName) {
      setStep('name');
      return false;
    }
    await onSignedIn();
    return true;
  }

  async function verify(value: string) {
    if (pending) return;
    setPending('verify');
    setError(null);
    setNotice(null);
    let next: 'done' | null = null;
    try {
      const result = await cloud<SignedIn>('signInWithCode', {
        email,
        code: value,
        locale: emailLocale,
      });
      if (await finish(result)) next = 'done';
    } catch (err) {
      setError(errorKey(err));
      if (errorKey(err) === 'errors.CODE_INVALID') setCode('');
    } finally {
      setPending(next);
    }
  }

  /** Development only: the same account and session, without the emailed code. */
  async function signInWithoutCode(address: string) {
    if (pending) return;
    setPending('verify');
    setError(null);
    setNotice(null);
    let next: 'done' | null = null;
    try {
      const result = await cloud<SignedIn>('devSignIn', { email: address, locale: emailLocale });
      setEmail(address.trim().toLowerCase());
      if (await finish(result)) next = 'done';
    } catch (err) {
      setError(devErrorKey(err));
    } finally {
      setPending(next);
    }
  }

  // Next.js inlines NODE_ENV, so production builds leave the panel out entirely.
  const devPanel = (panelStep: 'email' | 'code') =>
    process.env.NODE_ENV === 'development' ? (
      <DevSignIn
        step={panelStep}
        email={email}
        disabled={pending !== null}
        onSignIn={(address) => void signInWithoutCode(address)}
      />
    ) : null;

  async function submitName(event: FormEvent) {
    event.preventDefault();
    setPending('name');
    setError(null);
    let next: 'done' | null = null;
    try {
      const saved = await saveMyName(name);
      if (saved.error) {
        setError(`errors.${saved.error}`);
        return;
      }
      await onSignedIn();
      next = 'done';
    } catch {
      setError('errors.GENERIC');
    } finally {
      setPending(next);
    }
  }

  const errorBox = error ? (
    <Notice tone="danger" className="text-start">
      {tr(error as 'errors.GENERIC')}
    </Notice>
  ) : null;

  if (step === 'name')
    return (
      <form onSubmit={submitName} className="flex w-full flex-col gap-4 text-start">
        <div className="flex flex-col gap-1 text-center">
          <Heading className="text-2xl font-extrabold text-text">{t('nameTitle')}</Heading>
          <p className="text-text-muted">{t('nameBody')}</p>
        </div>
        <Field label={t('name')}>
          <TextInput
            autoFocus
            required
            maxLength={80}
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        {errorBox}
        <Button type="submit" size="lg" className="w-full" disabled={pending !== null}>
          {pending === 'name' ? t('saving') : t('continue')}
        </Button>
      </form>
    );

  if (step === 'code')
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void verify(code);
        }}
        className="flex w-full flex-col gap-4 text-start"
      >
        <div className="flex flex-col gap-1 text-center">
          <Heading className="text-2xl font-extrabold text-text">{t('codeTitle')}</Heading>
          <p className="text-text-muted">
            {t('codeBody', { email: maskEmail(email), minutes: SIGN_IN_CODE_TTL_MINUTES })}
          </p>
        </div>
        <Field label={t('code')}>
          <TextInput
            autoFocus
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={SIGN_IN_CODE_LENGTH + 2}
            value={code}
            onChange={(e) => {
              const value = e.target.value;
              setCode(value);
              // A whole code, typed or pasted: no extra tap needed.
              if (value.replace(/\D/g, '').length === SIGN_IN_CODE_LENGTH && !pending)
                void verify(value);
            }}
            className="text-center text-2xl font-extrabold tracking-[0.35em] tabular-nums"
          />
        </Field>
        {errorBox}
        {notice ? <Notice tone="success">{notice}</Notice> : null}
        <Button type="submit" size="lg" className="w-full" disabled={pending !== null}>
          {pending === 'verify' ? t('verifying') : (submitLabel ?? t('verify'))}
        </Button>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
          <Button
            variant="ghost"
            type="button"
            disabled={pending !== null || waitSeconds > 0}
            onClick={() => void send(email, true)}
          >
            {waitSeconds > 0 ? t('resendIn', { seconds: waitSeconds }) : t('resend')}
          </Button>
          <Button
            variant="ghost"
            type="button"
            disabled={pending !== null}
            onClick={() => {
              setStep('email');
              setError(null);
              setNotice(null);
            }}
          >
            {t('otherEmail')}
          </Button>
        </div>
        {devPanel('code')}
      </form>
    );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void send(email);
      }}
      className="flex w-full flex-col gap-4 text-start"
    >
      {intro}
      <Field label={t('email')}>
        <TextInput
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      {errorBox}
      <Button type="submit" size="lg" className="w-full" disabled={pending !== null}>
        {pending === 'send' ? t('sending') : t('sendCode')}
      </Button>
      {devPanel('email')}
    </form>
  );
}
