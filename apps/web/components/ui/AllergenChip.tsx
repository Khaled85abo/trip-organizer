import { Info, OctagonAlert, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AllergenCode, Severity } from '@trip-organizer/shared';
import { cx } from '@/lib/cx';

/**
 * An allergen with its severity. Uses the non-themeable safety tokens and
 * always pairs colour with an icon and a text label: severity is never shown
 * by colour alone (docs/05-design-system.md#token-architecture).
 */
const styles: Record<Severity, { className: string; Icon: typeof Info }> = {
  severe: { className: 'bg-allergen-severe text-on-allergen-severe font-bold', Icon: OctagonAlert },
  allergy: {
    className: 'bg-allergen-allergy-soft text-allergen-allergy font-semibold',
    Icon: TriangleAlert,
  },
  intolerance: { className: 'bg-allergen-intolerance-soft text-allergen-intolerance', Icon: Info },
  preference: { className: 'bg-allergen-intolerance-soft text-allergen-intolerance', Icon: Info },
};

export function AllergenChip({
  code,
  severity,
  className,
  compact = false,
}: {
  code: AllergenCode;
  severity: Severity;
  className?: string;
  /** Beside the allergen's name: only the level, smaller. */
  compact?: boolean;
}) {
  const t = useTranslations('allergens');
  const { className: tone, Icon } = styles[severity];
  return (
    <span
      data-severity={severity}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-pill',
        compact ? 'min-h-6 px-2 text-xs' : 'min-h-8 px-3 text-sm',
        tone,
        className,
      )}
    >
      <Icon
        aria-hidden
        className={cx('shrink-0', compact ? 'size-3.5' : 'size-4')}
        strokeWidth={2.5}
      />
      <span>
        {compact
          ? t(`severity.${severity}`)
          : t('label', { allergen: t(`codes.${code}`), severity: t(`severity.${severity}`) })}
      </span>
    </span>
  );
}
