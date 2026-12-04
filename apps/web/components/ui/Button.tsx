import { Slot } from '@radix-ui/react-slot';
import type { ButtonHTMLAttributes } from 'react';
import { cx } from '@/lib/cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg';

/**
 * design/: the main action is a glossy orange pill ("Save changes"), the
 * alternative a frosted pill with a hairline ("Reset").
 */
const variants: Record<ButtonVariant, string> = {
  primary: 'bg-cta text-on-cta font-bold hover:brightness-105',
  secondary:
    'bg-surface-raised/80 text-primary font-semibold ring-1 ring-inset ring-border-strong/45 backdrop-blur-md hover:bg-surface-raised',
  ghost: 'text-text font-medium hover:bg-text/8',
  danger: 'bg-danger text-on-danger font-semibold hover:bg-danger/90',
};

const sizes: Record<ButtonSize, string> = {
  // Both sizes keep the 44 × 44 px minimum touch target.
  md: 'min-h-11 px-5 text-sm',
  lg: 'min-h-14 px-7 text-base',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Render the child element (a link, say) with button styling. */
  asChild?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  asChild,
  className,
  type,
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot : 'button';
  return (
    <Component
      {...(asChild ? {} : { type: type ?? 'button' })}
      className={cx(
        'inline-flex select-none items-center justify-center gap-2 rounded-pill',
        'transition-[background-color,transform,box-shadow,filter] duration-150 active:scale-[0.97]',
        'disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}
