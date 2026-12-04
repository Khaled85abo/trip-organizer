'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  getTheme,
  tripThemeIds,
  type ModePreference,
  type TripThemeId,
} from '@trip-organizer/shared';
import { Badge } from '@/components/ui/Badge';
import { cx } from '@/lib/cx';

/**
 * Pick a trip theme with a live preview of each, rendered in the theme itself:
 * its hero, a card, a journey point and a button (docs/05-design-system.md#theme-system).
 */
export function ThemePicker({
  value,
  onChange,
  mode,
  suggested,
}: {
  value: TripThemeId;
  onChange: (id: TripThemeId) => void;
  mode: ModePreference;
  suggested?: TripThemeId;
}) {
  const t = useTranslations();
  return (
    <div
      role="radiogroup"
      aria-label={t('wizard.theme.label')}
      className="grid gap-4 sm:grid-cols-2"
    >
      {tripThemeIds.map((id) => {
        const theme = getTheme(id);
        const selected = value === id;
        const previewMode = mode === 'auto' ? theme.defaultMode : mode;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(id)}
            className={cx(
              'overflow-hidden rounded-card border-2 text-start transition-transform active:scale-[0.99]',
              selected
                ? 'border-primary shadow-raised'
                : 'border-border hover:border-border-strong',
            )}
          >
            <div data-theme={id} data-mode={previewMode} className="bg-background text-text">
              <div className="flex h-20 items-end justify-between bg-hero px-4 pb-3 text-on-hero">
                <span className="font-display text-xl">
                  <span aria-hidden>{theme.emoji} </span>
                  {t(`themes.${id}`)}
                </span>
                {selected ? (
                  <span className="grid size-7 place-items-center rounded-pill bg-on-hero text-primary">
                    <Check aria-hidden className="size-4" strokeWidth={3} />
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-3 p-4">
                <span
                  aria-hidden
                  className="grid size-9 shrink-0 place-items-center rounded-pill bg-accent text-on-accent"
                >
                  ●
                </span>
                <div className="card flex-1 px-3 py-2">
                  <p className="text-sm font-semibold">{t('wizard.theme.sampleTitle')}</p>
                  <p className="text-xs text-text-muted">{t('wizard.theme.sampleBody')}</p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 px-4 pb-4">
                <span className="inline-flex min-h-9 items-center rounded-control bg-primary px-3 text-xs font-semibold text-on-primary">
                  {t('wizard.theme.sampleButton')}
                </span>
                {suggested === id ? (
                  <Badge tone="accent">{t('wizard.theme.suggested')}</Badge>
                ) : null}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

/** A first guess at a fitting theme: winter months suggest Winter Aurora. Phase 3 adds more signals. */
export function suggestTheme(startDate: string): TripThemeId {
  const month = Number(startDate.slice(5, 7));
  return month >= 11 || month <= 3 ? 'winter-aurora' : 'archipelago';
}
