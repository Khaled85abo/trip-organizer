'use client';

import { LogIn } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { EmailCodeSignIn } from '@/components/auth/EmailCodeSignIn';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { acceptInvitationNow } from '@/lib/invite/actions';

/**
 * Joins the trip. Signed in: one tap. Signed out: the tap sends a sign-in
 * code to the invited address, and the trip is joined as soon as the code
 * (and, for a new account, a name) is in.
 */
export function JoinButton({
  token,
  locale,
  email,
  signedIn,
}: {
  token: string;
  locale: string;
  /** The invited address, where the code goes. */
  email: string;
  signedIn: boolean;
}) {
  const t = useTranslations('invite');
  const te = useTranslations('errors');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  async function accept() {
    const outcome = await acceptInvitationNow(token, locale);
    if (outcome?.error) setError(outcome.error);
    else if (outcome?.status === 'needs_approval') setWaiting(true);
  }

  if (waiting) return <Notice tone="info">{t('waitingApproval')}</Notice>;
  if (signingIn)
    return (
      <div className="flex flex-col gap-3">
        <EmailCodeSignIn
          locale={locale}
          initialEmail={email}
          sendOnStart
          headingLevel="h2"
          submitLabel={t('join')}
          onSignedIn={accept}
        />
        {error ? <Notice tone="danger">{te(error as 'GENERIC')}</Notice> : null}
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <Button
        size="lg"
        disabled={pending}
        className="w-full sm:w-auto"
        onClick={() => {
          if (!signedIn) return setSigningIn(true);
          startTransition(accept);
        }}
      >
        <LogIn aria-hidden className="size-5" />
        {pending ? t('joining') : t('join')}
      </Button>
      {error ? <Notice tone="danger">{te(error as 'GENERIC')}</Notice> : null}
    </div>
  );
}
