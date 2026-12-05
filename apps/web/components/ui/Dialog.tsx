'use client';

import * as RadixDialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { IconButton } from './IconButton';

/**
 * The themed element to portal into: the one around the opener, or else the
 * one around the page's main content. Never <html>, which carries the Home theme.
 */
function themedContainer(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const fromFocus = document.activeElement?.closest<HTMLElement>('[data-theme]');
  if (fromFocus && fromFocus !== document.documentElement) return fromFocus;
  return document.getElementById('main')?.closest<HTMLElement>('[data-theme]') ?? null;
}

/**
 * A modal dialog that keeps the trip's theme: it portals into the nearest
 * themed element instead of <body>. On phones it rises as a bottom sheet.
 * Radix handles focus trapping, Escape and returning focus.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  closeLabel,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  closeLabel: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg' | 'xl';
}) {
  const container = open ? themedContainer() : null;

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal container={container}>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-scrim data-[state=open]:animate-[fade-in_150ms_ease-out]" />
        <RadixDialog.Content
          className={cx(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-card bg-surface-raised text-text shadow-raised',
            'sm:inset-x-auto sm:bottom-auto sm:start-1/2 sm:top-1/2 sm:w-[calc(100%-2rem)] sm:-translate-y-1/2 sm:rounded-card',
            'sm:ltr:-translate-x-1/2 sm:rtl:translate-x-1/2',
            size === 'xl' ? 'sm:max-w-4xl' : size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg',
            'data-[state=open]:animate-[sheet-in_220ms_ease-out]',
          )}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <div className="flex items-start gap-3 border-b border-border/70 px-5 pb-3 pt-4">
            <div className="flex-1">
              <RadixDialog.Title className="font-display text-xl">{title}</RadixDialog.Title>
              {description ? (
                <RadixDialog.Description className="mt-1 text-sm text-text-muted">
                  {description}
                </RadixDialog.Description>
              ) : null}
            </div>
            <RadixDialog.Close asChild>
              <IconButton label={closeLabel} icon={<X className="size-5" />} />
            </RadixDialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer ? (
            <div className="flex flex-wrap justify-end gap-2 border-t border-border/70 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {footer}
            </div>
          ) : null}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
