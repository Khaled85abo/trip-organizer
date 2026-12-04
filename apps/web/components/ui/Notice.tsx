import type { ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import { cx } from '@/lib/cx';

const tones = {
  info: { className: 'bg-primary-soft text-on-primary-soft', Icon: Info },
  success: { className: 'bg-success text-on-success', Icon: CircleCheck },
  warning: { className: 'bg-warning text-on-warning', Icon: CircleAlert },
  danger: { className: 'bg-danger text-on-danger', Icon: CircleAlert },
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
  const { className: toneClass, Icon } = tones[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cx(
        'flex items-start gap-3 rounded-control px-4 py-3 text-sm shadow-card',
        toneClass,
        className,
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="flex-1">{children}</div>
      {action}
    </div>
  );
}
