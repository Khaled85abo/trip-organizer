import type { HTMLAttributes } from 'react';
import { cx } from '@/lib/cx';

export type BadgeTone = 'neutral' | 'primary' | 'accent' | 'success' | 'warning' | 'danger';

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-sunken text-text-muted',
  primary: 'bg-primary-soft text-on-primary-soft',
  accent: 'bg-cta text-on-cta',
  success: 'bg-success text-on-success',
  warning: 'bg-warning text-on-warning',
  danger: 'bg-danger text-on-danger',
};

export function Badge({
  tone = 'neutral',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-xs font-bold',
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
