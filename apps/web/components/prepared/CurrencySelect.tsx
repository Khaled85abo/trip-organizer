'use client';

import { useLocale } from 'next-intl';
import { useMemo, type SelectHTMLAttributes } from 'react';
import { knownCurrencies } from '@trip-organizer/shared';
import { Select } from '@/components/ui/Field';

/** Every currency the app knows, by its name in the reader's language. */
export function CurrencySelect({
  value,
  onChange,
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & {
  value: string;
  onChange: (currency: string) => void;
}) {
  const locale = useLocale();
  const options = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: 'currency' });
    return knownCurrencies
      .map((code) => ({ code, name: names.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [locale]);
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} {...props}>
      {options.map((o) => (
        <option key={o.code} value={o.code}>
          {o.name} ({o.code})
        </option>
      ))}
    </Select>
  );
}
