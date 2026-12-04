'use client';

import { OctagonAlert, TriangleAlert, Info, Wine, WineOff } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  mealConfigSchema,
  pickText,
  sortBySafety,
  type Conflict,
  type ProfileSnapshot,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Field, TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { cx } from '@/lib/cx';
import type { MyChoice, TimelineActivity } from '@/lib/parse/timeline';

/** One line per conflict, in plain words: "Contains tree nuts. You listed a severe allergy." */
export function ConflictLine({ conflict }: { conflict: Conflict }) {
  const t = useTranslations('meal');
  const ta = useTranslations('allergens');
  const tp = useTranslations('profile.dietTypes');
  if (conflict.kind === 'diet') {
    return (
      <p className="flex items-start gap-1.5 text-sm text-allergen-intolerance">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        {t('dietConflict', { diet: tp(conflict.diet) })}
      </p>
    );
  }
  const severe = conflict.severity === 'severe';
  const Icon = severe ? OctagonAlert : conflict.severity === 'allergy' ? TriangleAlert : Info;
  return (
    <p
      className={cx(
        'flex items-start gap-1.5 rounded-control px-2 py-1 text-sm',
        severe
          ? 'bg-allergen-severe font-bold text-on-allergen-severe'
          : conflict.severity === 'allergy'
            ? 'bg-allergen-allergy-soft font-semibold text-allergen-allergy'
            : 'bg-allergen-intolerance-soft text-allergen-intolerance',
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={2.5} />
      {t('allergenConflict', {
        allergen: ta(`codes.${conflict.code}`),
        severity: ta(`severity.${conflict.severity}`),
      })}
    </p>
  );
}

/**
 * The menu as a member sees it (docs/03-activity-modules.md#3--meal-lunch-breakfast-fika):
 * every dish checked against their profile, conflicting dishes flagged and
 * sorted last, one choice per course, a drink preference and a kitchen note.
 */
export function DishPicker({
  activity,
  choice,
  profile,
  locked,
  busy,
  onSave,
}: {
  activity: TimelineActivity;
  choice: MyChoice | null;
  profile: ProfileSnapshot | null;
  locked: boolean;
  busy: boolean;
  onSave: (
    value: { dishes: Record<string, string>; alcohol?: 'yes' | 'no' },
    note?: string,
  ) => void;
}) {
  const t = useTranslations('meal');
  const locale = useLocale();
  const config = mealConfigSchema.parse(activity.config);
  const current = (choice?.value ?? {}) as {
    dishes?: Record<string, string>;
    alcohol?: 'yes' | 'no';
  };
  const [dishes, setDishes] = useState<Record<string, string>>(current.dishes ?? {});
  const [alcohol, setAlcohol] = useState<'yes' | 'no' | undefined>(current.alcohol);
  const [note, setNote] = useState(choice?.note ?? '');
  const [editing, setEditing] = useState(!choice);
  const choosing = config.menuMode === 'choose';
  const courses = config.courses.filter((c) => c.dishes.length);

  const summary = [
    ...courses.map((c) => {
      const dish = c.dishes.find((d) => d.id === current.dishes?.[c.id]);
      return dish ? pickText(dish.name, locale) : null;
    }),
    current.alcohol ? (current.alcohol === 'no' ? t('noAlcohol') : t('withAlcohol')) : null,
  ].filter(Boolean);

  if (choice && !editing) {
    return (
      <div className="flex flex-col gap-2 rounded-card border-2 border-dashed border-primary/60 bg-primary-soft/50 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
          {t('yourTicket')}
        </p>
        <p className="font-display text-xl">{summary.join(' · ') || t('noted')}</p>
        {choice.note ? (
          <p className="text-sm text-text-muted">{t('noteToKitchen', { note: choice.note })}</p>
        ) : null}
        {!locked ? (
          <Button variant="ghost" className="w-fit" onClick={() => setEditing(true)}>
            {t('change')}
          </Button>
        ) : null}
      </div>
    );
  }

  if (choosing && courses.length === 0 && !config.askDrinks) {
    return <p className="text-sm text-text-muted">{t('menuComing')}</p>;
  }

  const complete =
    (!choosing || courses.every((c) => dishes[c.id])) && (!config.askDrinks || alcohol);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (complete)
          onSave(
            { dishes: choosing ? dishes : {}, ...(config.askDrinks && alcohol ? { alcohol } : {}) },
            note.trim() || undefined,
          );
      }}
    >
      {choosing
        ? courses.map((course) => (
            <fieldset key={course.id} className="flex flex-col gap-2">
              <legend className="mb-1 font-semibold">{pickText(course.title, locale)}</legend>
              {sortBySafety(course.dishes, profile).map(({ dish, conflicts }) => {
                const selected = dishes[course.id] === dish.id;
                return (
                  <label
                    key={dish.id}
                    className={cx(
                      'flex cursor-pointer flex-col gap-1.5 rounded-control border-2 p-3',
                      selected
                        ? 'border-primary bg-primary-soft/60'
                        : 'border-border hover:border-border-strong',
                    )}
                  >
                    <span className="flex items-start gap-3">
                      <input
                        type="radio"
                        name={`course-${course.id}`}
                        checked={selected}
                        disabled={locked}
                        onChange={() => setDishes((d) => ({ ...d, [course.id]: dish.id }))}
                        className="mt-1 size-5 shrink-0 accent-primary"
                      />
                      <span className="flex-1">
                        <span className="block font-medium">{pickText(dish.name, locale)}</span>
                        {dish.description ? (
                          <span className="block text-sm text-text-muted">
                            {pickText(dish.description, locale)}
                          </span>
                        ) : null}
                      </span>
                    </span>
                    {conflicts.map((c, i) => (
                      <ConflictLine key={i} conflict={c} />
                    ))}
                  </label>
                );
              })}
            </fieldset>
          ))
        : null}
      {config.askDrinks ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">{t('drinks')}</legend>
          <div className="flex flex-wrap gap-2">
            {(['no', 'yes'] as const).map((value) => (
              <label
                key={value}
                className={cx(
                  'flex min-h-11 cursor-pointer items-center gap-2 rounded-pill border-2 px-4',
                  alcohol === value ? 'border-primary bg-primary-soft/60' : 'border-border',
                )}
              >
                <input
                  type="radio"
                  name="alcohol"
                  checked={alcohol === value}
                  onChange={() => setAlcohol(value)}
                  className="sr-only"
                />
                {value === 'no' ? (
                  <WineOff aria-hidden className="size-4" />
                ) : (
                  <Wine aria-hidden className="size-4" />
                )}
                {value === 'no' ? t('noAlcohol') : t('withAlcohol')}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {config.kitchenNotes ? (
        <Field label={t('kitchenNote')} optional optionalLabel={t('optional')}>
          <TextArea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            rows={2}
          />
        </Field>
      ) : null}
      <Notice tone="info">{t('safety')}</Notice>
      <div className="flex gap-2">
        <Button type="submit" disabled={!complete || busy || locked}>
          {busy ? t('saving') : t('save')}
        </Button>
        {choice ? (
          <Button variant="ghost" onClick={() => setEditing(false)}>
            {t('keep')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
