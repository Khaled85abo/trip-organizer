'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { Button } from '@/components/ui/Button';

/** The accounts `npm run seed` creates (scripts/seed.ts), one tap each. */
export const devAccounts = [
  { email: 'organizer@example.test', member: null },
  { email: 'member1@example.test', member: 1 },
  { email: 'member2@example.test', member: 2 },
] as const;

/**
 * Development sign-in (docs/06-architecture.md#development-sign-in): while no
 * email service delivers codes, sign in as a seeded account or any address
 * without one. Rendered only in development (EmailCodeSignIn checks
 * `NODE_ENV`, so production builds drop it), and the server answers only
 * this machine.
 */
export function DevSignIn({
  step,
  email,
  disabled,
  onSignIn,
}: {
  /** On the address step: seeded accounts and the typed address. On the code step: skip the code. */
  step: 'email' | 'code';
  email: string;
  disabled: boolean;
  onSignIn: (email: string) => void;
}) {
  const t = useTranslations('signIn.dev');
  const titleId = useId();
  const typed = email.trim();

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      // The guide's screen captures hide development-only parts (e2e/guide).
      data-dev-only=""
      className="flex flex-col gap-3 rounded-control border border-dashed border-border-strong/60 bg-surface-sunken/60 p-4 text-start"
    >
      <div className="flex flex-col gap-1">
        <p id={titleId} className="text-xs font-extrabold uppercase tracking-wider text-text-muted">
          {t('title')}
        </p>
        <p className="text-sm text-text-muted">{t('body')}</p>
      </div>
      {step === 'code' ? (
        <Button variant="secondary" disabled={disabled} onClick={() => onSignIn(email)}>
          {t('skipCode')}
        </Button>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {devAccounts.map((account) => (
              <Button
                key={account.email}
                variant="secondary"
                disabled={disabled}
                title={account.email}
                onClick={() => onSignIn(account.email)}
              >
                {account.member === null ? t('organizer') : t('member', { n: account.member })}
              </Button>
            ))}
          </div>
          <Button variant="ghost" disabled={disabled || !typed} onClick={() => onSignIn(typed)}>
            {typed ? t('asAddress', { email: typed }) : t('typeAddress')}
          </Button>
        </>
      )}
    </div>
  );
}
