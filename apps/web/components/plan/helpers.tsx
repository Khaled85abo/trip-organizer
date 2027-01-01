'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import {
  utcToZonedDate,
  utcToZonedTime,
  zonedDateTimeToUtc,
  type TranslatableText,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { cx } from '@/lib/cx';

/** Sets the default text of a translatable value, keeping any translations. */
export function withText(text: TranslatableText | undefined, value: string): TranslatableText {
  return { ...(text ?? {}), default: value };
}

/** The translatable value, or nothing when the default is blank (optional fields). */
export function optionalText(text: TranslatableText | undefined): TranslatableText | undefined {
  return text?.default.trim() ? { ...text, default: text.default.trim() } : undefined;
}

/** A date and time in the trip's zone, as the ISO instant the server stores. */
export function toInstant(date: string, time: string, timeZone: string): string | undefined {
  if (!date || !time) return undefined;
  return zonedDateTimeToUtc(date, time, timeZone).toISOString();
}

export function fromInstant(iso: string | null | undefined, timeZone: string) {
  if (!iso) return { date: '', time: '' };
  const d = new Date(iso);
  return { date: utcToZonedDate(d, timeZone), time: utcToZonedTime(d, timeZone) };
}

/** Toggle chips for picking several values from a fixed list (allergens, diet labels). */
export function ChipToggles<T extends string>({
  label,
  options,
  value,
  onChange,
  render,
  hint,
  max = Infinity,
}: {
  label: string;
  options: readonly T[];
  value: readonly T[];
  onChange: (value: T[]) => void;
  render: (option: T) => ReactNode;
  hint?: string;
  /** How many can be chosen; the rest wait until one is taken back. */
  max?: number;
}) {
  const full = value.length >= max;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      {hint ? <p className="-mt-1 text-sm text-text-muted">{hint}</p> : null}
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const on = value.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={on}
              disabled={full && !on}
              onClick={() => onChange(on ? value.filter((v) => v !== option) : [...value, option])}
              className={cx(
                'min-h-9 rounded-pill border px-3 text-sm disabled:opacity-50',
                on
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-border-strong bg-surface text-text hover:bg-text/8',
              )}
            >
              {render(option)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** An editable list of short texts (what to bring, checklist items). */
export function TextList({
  label,
  items,
  onChange,
  addLabel,
  max = 20,
}: {
  label: string;
  items: TranslatableText[];
  onChange: (items: TranslatableText[]) => void;
  addLabel: string;
  max?: number;
}) {
  const tc = useTranslations('common');
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      {items.map((item, i) => (
        <div key={i} className="flex items-center gap-2">
          <TextInput
            aria-label={`${label} ${i + 1}`}
            value={item.default}
            onChange={(e) =>
              onChange(items.map((it, j) => (j === i ? withText(it, e.target.value) : it)))
            }
          />
          <IconButton
            label={tc('remove')}
            icon={<Trash2 className="size-5" />}
            onClick={() => onChange(items.filter((_, j) => j !== i))}
          />
        </div>
      ))}
      {items.length < max ? (
        <Button
          variant="ghost"
          className="w-fit"
          onClick={() => onChange([...items, { default: '' }])}
        >
          <Plus aria-hidden className="size-4" />
          {addLabel}
        </Button>
      ) : null}
    </fieldset>
  );
}

/** Drops empty list items before saving. */
export function cleanTexts(items: TranslatableText[] | undefined): TranslatableText[] {
  return (items ?? [])
    .filter((i) => i.default.trim())
    .map((i) => ({ ...i, default: i.default.trim() }));
}

/** Removes keys whose value is an empty string or undefined, so optional fields stay absent. */
export function compact<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined && v !== '' && v !== null),
  ) as T;
}
