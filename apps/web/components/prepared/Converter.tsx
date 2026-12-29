'use client';

import { ArrowDownUp } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import type { ExchangeRates } from '@trip-organizer/shared';
import { Field, Select, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { SectionHeading } from '@/components/ui/PageHero';
import {
  bankRate,
  formatMoney,
  likelyHome,
  moneyKey,
  readAmount,
  readMoney,
  type MoneySettings,
} from '@/lib/prepared/money';
import { readLocal, useLocal, writeLocal } from '@/lib/storage/local';

/** The destination's money in the member's own, with the bank's rate or one they type. */
export function Converter({
  userId,
  local,
  rates,
}: {
  userId: string;
  local: string;
  rates: ExchangeRates | null;
}) {
  const t = useTranslations('goodToKnow.money');
  const locale = useLocale();
  const format = useFormatter();
  const key = moneyKey(userId);
  const raw = useLocal(key);
  const settings = useMemo(() => readMoney(raw), [raw]);
  const save = (part: Partial<MoneySettings>) =>
    writeLocal(key, JSON.stringify({ ...readMoney(readLocal(key)), ...part }));

  const home =
    settings.home && settings.home !== local
      ? settings.home
      : likelyHome(Intl.DateTimeFormat().resolvedOptions().timeZone, local);
  const [amount, setAmount] = useState('');
  const [toHome, setToHome] = useState(true);
  const [ownText, setOwnText] = useState<string | null>(null);

  const names = useMemo(() => new Intl.DisplayNames([locale], { type: 'currency' }), [locale]);
  const choices = useMemo(
    () =>
      [...new Set([home, ...Object.keys(rates?.perEuro ?? { EUR: 1, USD: 1, GBP: 1, SEK: 1 })])]
        .filter((c) => c !== local)
        .sort((a, b) => (names.of(a) ?? a).localeCompare(names.of(b) ?? b, locale)),
    [home, rates, local, names, locale],
  );

  const pair = `${home}>${local}`;
  const bank = bankRate(rates, home, local);
  const own = settings.own[pair] ?? null;
  /** How much local money one of their own is. */
  const rate = bank ?? own;
  const typed = readAmount(amount);
  const from = toHome ? local : home;
  const to = toHome ? home : local;
  const result = rate && typed !== null ? (toHome ? typed / rate : typed * rate) : null;

  return (
    <section aria-labelledby="converter" className="flex flex-col gap-3">
      <SectionHeading id="converter" title={t('converter')} />
      <div className="card flex flex-col gap-4 p-4 sm:p-5">
        <Field label={t('own')}>
          <Select value={home} onChange={(e) => save({ home: e.target.value })}>
            {choices.map((c) => (
              <option key={c} value={c}>
                {names.of(c) ?? c} ({c})
              </option>
            ))}
          </Select>
        </Field>
        {bank === null ? (
          <Field label={t('rate', { home, local })} hint={t('rateHint')}>
            <TextInput
              inputMode="decimal"
              dir="ltr"
              value={ownText ?? (own === null ? '' : String(own))}
              onChange={(e) => {
                setOwnText(e.target.value);
                const value = readAmount(e.target.value);
                const { [pair]: _old, ...others } = settings.own;
                save({ own: value ? { ...others, [pair]: value } : others });
              }}
            />
          </Field>
        ) : null}
        <div className="flex items-end gap-2">
          <Field label={t('amount', { currency: names.of(from) ?? from })} className="flex-1">
            <TextInput
              inputMode="decimal"
              dir="ltr"
              value={amount}
              placeholder="100"
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <IconButton
            label={t('swap')}
            icon={<ArrowDownUp aria-hidden className="size-5" />}
            onClick={() => setToHome(!toHome)}
          />
        </div>
        <p aria-live="polite" className="min-h-9 text-2xl font-extrabold tabular-nums text-text">
          {result !== null ? <bdi>{formatMoney(result, to, locale)}</bdi> : null}
        </p>
        {bank !== null && rates ? (
          <p className="text-sm text-text-muted">
            {t('source', {
              date: format.dateTime(new Date(`${rates.date}T12:00:00Z`), {
                day: 'numeric',
                month: 'long',
                timeZone: 'UTC',
              }),
            })}
          </p>
        ) : own === null ? (
          <Notice>{t('noRate')}</Notice>
        ) : null}
      </div>
    </section>
  );
}
