'use client';

import { motion } from 'motion/react';
import { useId, useRef, type KeyboardEvent } from 'react';
import { cx } from '@/lib/cx';
import { useDirection } from '@/lib/motion/direction';

export interface ViewTab<T extends string> {
  value: T;
  label: string;
  /** Shown after the label, as a small number. */
  count?: number;
}

/**
 * Two or three views of one list, as tabs drawn like `SegmentedControl`: the
 * selection pill slides between them with the theme's spring. Tabs select on
 * arrow keys (following the reading direction), Home and End. The caller
 * gets `id` and the props of the one panel they control from `useViewTabs()`.
 */
export function ViewTabs<T extends string>({
  id,
  label,
  tabs,
  value,
  onChange,
  className,
}: {
  /** From `useViewTabs()`, shared with the panel. */
  id: string;
  label: string;
  tabs: ViewTab<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const dir = useDirection();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    let next: number | null = null;
    if (event.key === (dir === 1 ? 'ArrowRight' : 'ArrowLeft')) next = index + 1;
    if (event.key === (dir === 1 ? 'ArrowLeft' : 'ArrowRight')) next = index - 1;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    next = (next + tabs.length) % tabs.length;
    onChange(tabs[next]!.value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cx(
        'flex gap-1 rounded-pill bg-surface-sunken/80 p-1 ring-1 ring-inset ring-border/70',
        className,
      )}
    >
      {tabs.map((tab, index) => {
        const selected = tab.value === value;
        return (
          <button
            key={tab.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            id={tabId(id, tab.value)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId(id)}
            // "Ended 3", not "Ended3": the label and its count as separate words.
            aria-label={tab.count === undefined ? undefined : `${tab.label} ${tab.count}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.value)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={cx(
              'relative inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-pill px-4 text-sm font-bold',
              selected ? 'text-on-primary' : 'text-text-muted hover:text-text',
            )}
          >
            {selected ? (
              <motion.span
                layoutId={`${id}-pill`}
                aria-hidden
                className="absolute inset-0 rounded-pill bg-primary shadow-card"
              />
            ) : null}
            <span className="relative">{tab.label}</span>
            {tab.count !== undefined ? (
              <span
                className={cx(
                  'relative min-w-6 rounded-pill px-1.5 text-xs font-extrabold tabular-nums leading-5',
                  selected ? 'bg-on-primary/20 text-on-primary' : 'bg-surface text-text-muted',
                )}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** The tabs' id, and the props of the panel they control (the element showing the selected view). */
export function useViewTabs(): {
  id: string;
  panelProps: (value: string) => { id: string; role: 'tabpanel'; 'aria-labelledby': string };
} {
  const id = useId();
  return {
    id,
    panelProps: (value) => ({
      id: panelId(id),
      role: 'tabpanel',
      'aria-labelledby': tabId(id, value),
    }),
  };
}

const tabId = (id: string, value: string) => `${id}-tab-${value}`;
const panelId = (id: string) => `${id}-panel`;
