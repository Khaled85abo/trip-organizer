'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { stepArts, type ModuleType, type StepArt } from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { artTone, moduleArtKind, ModuleArt } from '@/components/art/ModuleArt';
import { cx } from '@/lib/cx';

/**
 * The step's look in the editor: a row of the gallery's illustrations. The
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
  const fallback = moduleArtKind(type, config);
  const current = value ?? fallback;
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="font-semibold">{t('lookLabel')}</legend>
      <p className="text-sm text-text-muted">{t('lookHint')}</p>
      <div
        role="radiogroup"
        aria-label={t('lookLabel')}
        className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-2 pt-1 [scrollbar-width:none]"
      >
        {stepArts.map((art) => {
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
        })}
      </div>
    </fieldset>
  );
}
