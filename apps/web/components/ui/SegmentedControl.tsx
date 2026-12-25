'use client';

import { motion } from 'motion/react';
import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { useDirection } from '@/lib/motion/direction';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  /** The label's own language, when it differs from the page's (a language's name). */
  lang?: string;
}

/**
 * A radio group drawn as segments. The selection pill slides between options
 * with the theme's spring; arrow keys follow the reading direction.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const id = useId();
  const dir = useDirection();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const forward =
      event.key === 'ArrowDown' || event.key === (dir === 1 ? 'ArrowRight' : 'ArrowLeft');
    const backward =
      event.key === 'ArrowUp' || event.key === (dir === 1 ? 'ArrowLeft' : 'ArrowRight');
    if (!forward && !backward) return;
    event.preventDefault();
    const next = (index + (forward ? 1 : -1) + options.length) % options.length;
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx(
        'flex gap-1 rounded-pill bg-surface-sunken/80 p-1 ring-1 ring-inset ring-border/70',
        className,
      )}
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={cx(
              'relative inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-pill px-3 text-sm font-semibold',
              selected ? 'text-on-primary' : 'text-text-muted hover:text-text',
            )}
          >
            {selected ? (
              <motion.span
                layoutId={`${id}-pill`}
                aria-hidden
                className="absolute inset-0 -z-0 rounded-pill bg-primary shadow-card"
              />
            ) : null}
            <span lang={option.lang} className="relative inline-flex items-center gap-1.5">
              {option.icon ? <span aria-hidden>{option.icon}</span> : null}
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
