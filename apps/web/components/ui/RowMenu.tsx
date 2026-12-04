'use client';

import * as Popover from '@radix-ui/react-popover';
import { MoreHorizontal } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { usePortalContainer } from '@/lib/theme/usePortalContainer';

export interface RowMenuItem {
  key: string;
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  tone?: 'danger';
}

/**
 * The "more" button at the end of a row: the actions a row has besides its
 * main one (duplicate, copy to another day, delete), kept out of sight so
 * lists read like the member screens rather than toolbars.
 */
export function RowMenu({ label, items }: { label: string; items: (RowMenuItem | false)[] }) {
  const [open, setOpen] = useState(false);
  const [triggerRef, container] = usePortalContainer();
  const shown = items.filter((i): i is RowMenuItem => Boolean(i));
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        ref={triggerRef}
        aria-label={label}
        title={label}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-pill text-text-muted transition-colors hover:bg-text/8 hover:text-text"
      >
        <MoreHorizontal aria-hidden className="size-5" />
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 flex min-w-52 flex-col gap-0.5 rounded-card bg-surface-raised p-1.5 text-text shadow-raised [animation:fade-in_150ms_ease]"
        >
          {shown.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={cx(
                'flex min-h-11 items-center gap-3 rounded-control px-3 text-start text-sm font-semibold',
                item.tone === 'danger' ? 'text-danger hover:bg-danger/10' : 'hover:bg-text/6',
              )}
            >
              {item.icon ? (
                <span
                  aria-hidden
                  className={cx('inline-flex', item.tone !== 'danger' && 'text-text-muted')}
                >
                  {item.icon}
                </span>
              ) : null}
              {item.label}
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
