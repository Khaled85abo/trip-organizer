import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from '@/lib/cx';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Accessible name. Icon buttons have no visible text, so this is required. */
  label: string;
  icon: ReactNode;
  /** Mirror directional icons (arrows, chevrons, back) in RTL. */
  mirrorInRtl?: boolean;
  /** A frosted round button, for buttons that float over scenery or content. */
  floating?: boolean;
}

export function IconButton({
  label,
  icon,
  mirrorInRtl,
  floating,
  className,
  type,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type ?? 'button'}
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-pill text-text',
        'transition-[background-color,transform] duration-150 active:scale-95',
        floating ? 'glass hover:bg-surface-raised' : 'hover:bg-text/8',
        'disabled:pointer-events-none disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <span aria-hidden className={cx('inline-flex', mirrorInRtl && 'rtl:-scale-x-100')}>
        {icon}
      </span>
    </button>
  );
}
