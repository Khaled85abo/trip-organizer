'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { openBigScreenInputSchema } from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { cloud, errorKey } from '@/lib/parse/cloud';

/** What a TV opens: the number from the organizer's phone turns it into the trip's screen. */
export function ScreenCode() {
  const t = useTranslations('bigScreen');
  const te = useTranslations();
  const locale = useLocale();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!openBigScreenInputSchema.safeParse({ code }).success) {
      setError('errors.SCREEN_CODE_INVALID');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { token } = await cloud<{ token: string }>('openBigScreen', { code });
      window.location.replace(`/${locale}/screen/${token}`);
    } catch (err) {
      setError(errorKey(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="card flex flex-col gap-5 p-6 sm:p-8">
      <div className="flex items-center gap-4">
        <Bubble tone={artTone('sparkles')} className="size-20 shrink-0">
          <ModuleArt kind="sparkles" />
        </Bubble>
        <h1 className="text-3xl font-extrabold leading-tight text-text">{t('codeTitle')}</h1>
      </div>
      <Field label={t('codeLabel')} hint={t('codeHint')}>
        <TextInput
          value={code}
          onChange={(e) => setCode(e.target.value)}
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          dir="ltr"
          maxLength={12}
          className="text-center text-3xl font-extrabold tabular-nums tracking-widest"
        />
      </Field>
      {error ? <Notice tone="danger">{te(error as 'errors.GENERIC')}</Notice> : null}
      <Button type="submit" size="lg" disabled={busy}>
        {t('codeOpen')}
      </Button>
    </form>
  );
}
