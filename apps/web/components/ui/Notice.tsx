import type { ReactNode } from 'react';
import { Check, Info, TriangleAlert } from 'lucide-react';
import { cx } from '@/lib/cx';

/**
 * design/'s note ("You can change your choice anytime…"): a soft tint with a
 * round, filled icon. The tint is light and the text stays in the text
 * colour, so every tone reads at full contrast; the icon carries the tone.
 */
const tones = {
  info: {
    box: 'bg-[color-mix(in_srgb,var(--color-primary)_10%,var(--color-surface-raised))]',
    icon: 'bg-primary text-on-primary',
    Icon: Info,
  },
  success: {
    box: 'bg-[color-mix(in_srgb,var(--color-success)_12%,var(--color-surface-raised))]',
    icon: 'bg-success text-on-success',
    Icon: Check,
  },
  warning: {
    box: 'bg-[color-mix(in_srgb,var(--color-warning)_14%,var(--color-surface-raised))]',
    icon: 'bg-warning text-on-warning',
    Icon: TriangleAlert,
  },
  danger: {
    box: 'bg-[color-mix(in_srgb,var(--color-danger)_12%,var(--color-surface-raised))]',
    icon: 'bg-danger text-on-danger',
    Icon: TriangleAlert,
  },
} as const;

/** A short message in context. Errors are announced (`role="alert"`), others politely. */
export function Notice({
  tone = 'info',
  children,
  className,
  action,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  const { box, icon, Icon } = tones[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cx(
        'flex items-start gap-3 rounded-card px-4 py-3.5 text-sm leading-relaxed text-text ring-1 ring-inset ring-surface-raised/70',
        box,
        className,
      )}
    >
      <span
        aria-hidden
        className={cx(
          'grid size-7 shrink-0 place-items-center rounded-pill shadow-[inset_0_1px_0_#ffffff59,0_4px_10px_-4px_#0000004d]',
          icon,
        )}
      >
        <Icon className="size-4" strokeWidth={2.75} />
      </span>
      <div className="min-w-0 flex-1 self-center">{children}</div>
      {action}
    </div>
  );
}
