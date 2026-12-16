'use client';

import { Lock } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { deadlinePresets } from '@trip-organizer/shared';
import { GuideLink } from '@/components/guide/GuideLink';
import { Field, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { cx } from '@/lib/cx';
import type { Draft } from './ActivityEditor';

const options = [...deadlinePresets, 'custom', 'none'] as const;

/** Whether the activity gives members who do not choose a default. */
function hasDefault(draft: Draft): boolean {
  if (draft.type === 'meal') return Boolean(draft.config.defaultChoice);
  if (draft.type === 'transport')
    return Boolean((draft.config.travel as { defaultWay?: string } | undefined)?.defaultWay);
  return false;
}

/**
 * When members' choices close (a meal's dishes, how they travel, a slot):
 * before then they can choose and change; after, the choice is locked, and
 * members who did not choose get the default, if there is one. Said in
 * plain words with the exact time, as members will see it.
 */
export function ChoicesClose({
  draft,
  deadline,
  timeZone,
  onChange,
}: {
  draft: Draft;
  deadline: string | undefined;
  timeZone: string;
  onChange: (patch: Partial<Draft>) => void;
}) {
  const t = useTranslations('plan.choicesClose');
  const tc = useTranslations('common');
  const format = useFormatter();
  const when = deadline
    ? format.dateTime(new Date(deadline), {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone,
      })
    : null;

  return (
    <section className="flex flex-col gap-3">
      <h3 className="flex items-center gap-2 font-semibold">
        <Lock aria-hidden className="size-4 text-primary" />
        {t('title')}
        <GuideLink href="/guide/organizer/choices" className="-my-1" />
      </h3>
      <p className="text-sm text-text-muted">{t('hint')}</p>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{t('title')}</legend>
        {options.map((option) => (
          <label
            key={option}
            className={cx(
              'cursor-pointer rounded-pill px-3.5 py-2 text-sm font-semibold ring-1 ring-inset transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus',
              draft.deadlinePreset === option
                ? 'bg-primary text-on-primary ring-primary'
                : 'bg-surface-raised text-text ring-border hover:bg-surface-sunken',
            )}
          >
            <input
              type="radio"
              name="choices-close"
              value={option}
              checked={draft.deadlinePreset === option}
              onChange={() =>
                onChange({
                  deadlinePreset: option,
                  // A custom time starts from what the preset gave, so it is easy to nudge.
                  ...(option === 'custom' && deadline && !draft.deadlineDate
                    ? {
                        deadlineDate: deadline.slice(0, 10),
                        deadlineTime: draft.startTime || '12:00',
                      }
                    : {}),
                })
              }
              className="sr-only"
            />
            {t(`options.${option}`)}
          </label>
        ))}
      </fieldset>
      {draft.deadlinePreset === 'custom' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('date')}>
            <TextInput
              type="date"
              value={draft.deadlineDate}
              onChange={(e) => onChange({ deadlineDate: e.target.value })}
            />
          </Field>
          <Field label={t('time')}>
            <TextInput
              type="time"
              value={draft.deadlineTime}
              onChange={(e) => onChange({ deadlineTime: e.target.value })}
            />
          </Field>
        </div>
      ) : null}
      {when ? (
        <Notice tone="info">
          <p className="font-semibold">{t('result', { when })}</p>
          <p className="text-sm">{hasDefault(draft) ? t('thenDefault') : t('thenNoDefault')}</p>
        </Notice>
      ) : draft.deadlinePreset === 'none' ? (
        <Notice tone="warning">{t('noneWarning')}</Notice>
      ) : (
        <p className="text-sm text-text-muted">{tc('optional')}</p>
      )}
    </section>
  );
}
