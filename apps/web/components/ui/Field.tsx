'use client';

import {
  cloneElement,
  isValidElement,
  useId,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cx } from '@/lib/cx';

/**
 * A labelled form control with an optional hint and error. The label, hint
 * and error are wired to the control with `id`, `aria-describedby` and
 * `aria-invalid`, so assistive tech reads them together.
 */
export function Field({
  label,
  hint,
  error,
  children,
  className,
  optional,
  optionalLabel,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactElement<{ id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }>;
  className?: string;
  optional?: boolean;
  optionalLabel?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-text">
        {label}
        {optional && optionalLabel ? (
          <span className="ms-1 font-normal text-text-muted">({optionalLabel})</span>
        ) : null}
      </label>
      {isValidElement(children)
        ? cloneElement(children, {
            id,
            ...(describedBy ? { 'aria-describedby': describedBy } : {}),
            ...(error ? { 'aria-invalid': true } : {}),
          })
        : children}
      {hint ? (
        <p id={hintId} className="text-sm text-text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const control =
  'w-full min-h-12 rounded-control border border-border-strong bg-surface-raised px-4 text-base text-text shadow-[inset_0_1px_2px_#0000000d] placeholder:text-text-muted aria-[invalid=true]:border-danger';

export function TextInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(control, className)} {...props} />;
}

export function TextArea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea className={cx(control, 'min-h-24 py-2 leading-relaxed', className)} {...props} />
  );
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx(control, 'pe-8', className)} {...props} />;
}

/** An on/off switch: a button with `role="switch"`, labelled by its visible text. */
export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-0.5">
        <span id={`${id}-label`} className="text-sm font-medium text-text">
          {label}
        </span>
        {description ? (
          <span id={`${id}-desc`} className="text-sm text-text-muted">
            {description}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? `${id}-desc` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative inline-flex h-7 w-12 shrink-0 items-center rounded-pill border-2 transition-colors',
          'disabled:opacity-50',
          checked ? 'border-primary bg-primary' : 'border-border-strong bg-surface-sunken',
        )}
      >
        <span
          aria-hidden
          className={cx(
            'inline-block size-5 rounded-pill shadow-card transition-transform',
            checked
              ? 'translate-x-5 bg-on-primary rtl:-translate-x-5'
              : 'translate-x-0.5 bg-text-muted rtl:-translate-x-0.5',
          )}
        />
      </button>
    </div>
  );
}

/** A checkbox with its label to the inline end, at least 44 px tall. */
export function Checkbox({
  checked,
  onChange,
  label,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx('flex min-h-11 cursor-pointer items-center gap-3 text-sm', className)}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-5 shrink-0 accent-primary"
      />
      <span>{label}</span>
    </label>
  );
}
