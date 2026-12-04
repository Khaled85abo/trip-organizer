'use client';

import { LogIn } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useTransition } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { acceptInvitationNow, joinInvitation } from '@/lib/invite/actions';

/**
 * Joins the trip. After signing in, the page comes back with `?join=1` and
 * accepts on its own, so the invitee taps "Join" only once.
 */
export function JoinButton({
  token,
  locale,
  autoAccept,
}: {
  token: string;
  locale: string;
  autoAccept: boolean;
}) {
  const t = useTranslations('invite');
  const te = useTranslations('errors');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const started = useRef(false);

  const run = (accept: boolean) =>
    startTransition(async () => {
      const outcome = accept
        ? await acceptInvitationNow(token, locale)
        : await joinInvitation(token, locale);
      if (outcome?.error) setError(outcome.error);
      else if (outcome && 'status' in outcome && outcome.status === 'needs_approval')
        setWaiting(true);
    });

  useEffect(() => {
    if (autoAccept && !started.current) {
      started.current = true;
      run(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on arrival
  }, [autoAccept]);

  if (waiting) return <Notice tone="info">{t('waitingApproval')}</Notice>;
  return (
    <div className="flex flex-col gap-3">
      <Button size="lg" onClick={() => run(false)} disabled={pending} className="w-full sm:w-auto">
        <LogIn aria-hidden className="size-5" />
        {pending ? t('joining') : t('join')}
      </Button>
      {error ? <Notice tone="danger">{te(error as 'GENERIC')}</Notice> : null}
    </div>
  );
}
