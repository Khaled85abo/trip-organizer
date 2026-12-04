import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import type { BubbleTone } from './ModuleArt';

/**
 * The glossy round frame an illustration sits in, like the points on the
 * Journey path in design/. `active` adds the warm glow of the point that is
 * happening now or next. Decorative: callers label the thing it shows.
 */
export function Bubble({
  tone,
  active,
  muted,
  className,
  children,
}: {
  tone: BubbleTone;
  active?: boolean;
  /** Past or cancelled: quieter colours. */
  muted?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden
      data-tone={tone}
      data-active={active || undefined}
      data-muted={muted || undefined}
      className={cx('bubble', className)}
    >
      {children}
    </span>
  );
}
