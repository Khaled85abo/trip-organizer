'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { FollowMailView } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { cloud, errorKey } from '@/lib/parse/cloud';

/**
 * Behind the links in the emails: yes, no, or stop. Nothing happens by opening
 * it, because mail programs open links by themselves; only a button decides.
 */
export function FollowMail({ token, initial }: { token: string; initial: FollowMailView }) {
  const t = useTranslations('follow');
  const tr = useTranslations();
  const [done, setDone] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const set = async (on: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await cloud('setFollowMail', { token, on });
      setDone(on);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  const { name, email } = initial;
  return (
    <div className="card flex flex-col gap-4 p-6 sm:p-8">
      <h1 className="text-2xl font-extrabold leading-tight text-text">
        {t(initial.on || done ? 'mailOn' : 'mailQuestion', { name })}
      </h1>
      <p className="text-text-muted">
        <bdi dir="ltr">{email}</bdi>
      </p>
      {error ? <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
      {done !== null ? (
        <Notice tone="success">{done ? t('mailYesDone', { name }) : t('mailNoDone')}</Notice>
      ) : (
        <div className="flex flex-wrap gap-2">
          {initial.on ? null : (
            <Button disabled={busy} onClick={() => void set(true)}>
              {t('mailYes')}
            </Button>
          )}
          <Button variant="secondary" disabled={busy} onClick={() => void set(false)}>
            {t(initial.on ? 'mailStop' : 'mailNo')}
          </Button>
        </div>
      )}
    </div>
  );
}
