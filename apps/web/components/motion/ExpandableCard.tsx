'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { cx } from '@/lib/cx';

/**
 * The shared-element transition from docs/05-design-system.md#signature-moments:
 * a card expands into its detail view from where it was, and content staggers
 * in. With reduced motion it cross-fades instead (MotionProvider).
 *
 * The detail is a modal dialog: focus moves into it, Escape closes it, and
 * focus returns to the card.
 */
export function ExpandableCard({
  summary,
  detail,
  closeLabel,
  className,
}: {
  summary: ReactNode;
  detail: ReactNode;
  closeLabel: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <motion.button
        ref={trigger}
        layoutId={`${id}-card`}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={cx('card block w-full p-5 text-start', className)}
      >
        <motion.div layoutId={`${id}-summary`}>{summary}</motion.div>
      </motion.button>

      <AnimatePresence onExitComplete={() => trigger.current?.focus()}>
        {open ? (
          <div className="fixed inset-0 z-50 grid place-items-center p-4">
            <motion.div
              aria-hidden
              className="absolute inset-0 bg-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              ref={dialog}
              role="dialog"
              aria-modal="true"
              tabIndex={-1}
              layoutId={`${id}-card`}
              className="card relative w-full max-w-lg bg-surface-raised p-6 shadow-raised"
            >
              <div className="absolute end-3 top-3">
                <IconButton
                  label={closeLabel}
                  icon={<X className="size-5" />}
                  onClick={() => setOpen(false)}
                />
              </div>
              <motion.div layoutId={`${id}-summary`}>{summary}</motion.div>
              <motion.div
                className="mt-4"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0, transition: { delay: 0.12 } }}
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
              >
                {detail}
              </motion.div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
