'use client';

import { KeyRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { useRouter } from '@/i18n/navigation';
import { submitPin } from '@/lib/partner/actions';

/** Asks for the PIN the organizer gave by phone. Attempts are limited on the server. */
export function PinForm({ token, initialError }: { token: string; initialError?: string }) {
  const t = useTranslations('partnerView');
  const te = useTranslations('errors');
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | undefined>(initialError);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="card mx-auto flex w-full max-w-sm flex-col gap-4 p-6"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await submitPin(token, pin);
          if (res.ok) router.refresh();
          else setError(res.reason);
        });
      }}
    >
      <KeyRound aria-hidden className="size-8 text-primary" />
      <h1 className="font-display text-2xl">{t('pinTitle')}</h1>
      <p className="text-sm text-text-muted">{t('pinBody')}</p>
      <Field label={t('pin')}>
        <TextInput
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={8}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        />
      </Field>
      {error && error !== 'PIN_REQUIRED' ? (
        <Notice tone="danger">{te(error as 'PIN_INVALID')}</Notice>
      ) : null}
      <Button type="submit" disabled={pending || pin.length < 4}>
        {t('open')}
      </Button>
    </form>
  );
}
