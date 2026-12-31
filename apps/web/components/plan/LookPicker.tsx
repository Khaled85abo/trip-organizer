'use client';

import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import {
  stepArts,
  stepCategories,
  stepKinds,
  type ModuleType,
  type StepArt,
  type StepCategory,
  type StepKind,
} from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { artTone, moduleArtKind, ModuleArt } from '@/components/art/ModuleArt';
import { cx } from '@/lib/cx';

/** Each look under the first kind of step that wears it; the few no kind wears come last. */
const categoryOf = new Map<StepArt, StepCategory>();
for (const kind of stepKinds as readonly StepKind[])
  if (!categoryOf.has(kind.art)) categoryOf.set(kind.art, kind.category);
const groups = [
  ...stepCategories.map((c) => ({
    category: c,
    arts: stepArts.filter((art) => categoryOf.get(art) === c),
  })),
  { category: null, arts: stepArts.filter((art) => !categoryOf.has(art)) },
];

/**
 * The step's look in the editor. First the looks of the same family as the one
 * it has (a picnic beside the pizza); all of them, by group, one tap away. The
 * chosen one is alive; the module's own art is the default (no look stored).
 */
export function LookPicker({
  type,
  config,
  value,
  onChange,
}: {
  type: ModuleType;
  config: Record<string, unknown>;
  value: StepArt | null;
  onChange: (art: StepArt | null) => void;
}) {
  const t = useTranslations('steps');
  const listId = useId();
  const [all, setAll] = useState(false);
  const fallback = moduleArtKind(type, config);
  const current = value ?? fallback;
  // The family of the look it opened with, so a choice does not reshuffle the row.
  const [family] = useState(() => {
    const own = categoryOf.get(current as StepArt) ?? 'together';
    const arts = groups.find((g) => g.category === own)?.arts ?? [];
    return [current as StepArt, ...arts.filter((art) => art !== current)];
  });
  const near = family.includes(current as StepArt) ? family : [current as StepArt, ...family];

  const look = (art: StepArt) => {
    const selected = art === current;
    return (
      <button
        key={art}
        type="button"
        role="radio"
        aria-checked={selected}
        aria-label={t(`looks.${art}`)}
        title={t(`looks.${art}`)}
        onClick={() => onChange(art === fallback ? null : art)}
        className={cx(
          'relative shrink-0 rounded-pill p-1 outline-offset-2 transition-transform',
          selected ? 'ring-2 ring-primary' : 'hover:scale-105',
        )}
      >
        <Bubble tone={artTone(art)} className="size-14">
          <ModuleArt kind={art} live={selected} />
        </Bubble>
        {selected ? (
          <span className="absolute -end-0.5 -top-0.5 grid size-5 place-items-center rounded-pill bg-primary text-on-primary shadow-card">
            <Check aria-hidden className="size-3" strokeWidth={3} />
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="font-semibold">{t('lookLabel')}</legend>
      <p className="text-sm text-text-muted">{t('lookHint')}</p>
      <div id={listId} role="radiogroup" aria-label={t('lookLabel')}>
        {all ? (
          <div className="flex flex-col gap-3 pt-1">
            {groups.map((group) =>
              group.arts.length ? (
                <div key={group.category ?? 'other'} className="flex flex-col gap-1">
                  {group.category ? (
                    <p className="text-sm font-bold text-text">
                      {t(`categories.${group.category}`)}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-1.5">{group.arts.map(look)}</div>
                </div>
              ) : null,
            )}
          </div>
        ) : (
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-2 pt-1 [scrollbar-width:none]">
            {near.map(look)}
          </div>
        )}
      </div>
      <button
        type="button"
        aria-expanded={all}
        aria-controls={listId}
        onClick={() => setAll((on) => !on)}
        className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-pill px-1 text-sm font-bold text-primary"
      >
        {all ? (
          <ChevronUp aria-hidden className="size-4" />
        ) : (
          <ChevronDown aria-hidden className="size-4" />
        )}
        {all ? t('lookFewer') : t('lookAll', { count: stepArts.length })}
      </button>
    </fieldset>
  );
}
