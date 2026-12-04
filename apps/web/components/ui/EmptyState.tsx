import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';

/**
 * A friendly empty screen: an illustration, a short title, one sentence, and
 * at most one or two actions.
 */
export function EmptyState({
  illustration,
  title,
  body,
  children,
  className,
}: {
  illustration?: ReactNode;
  title: string;
  body?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cx(
        'mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-12 text-center',
        className,
      )}
    >
      {illustration ? (
        <div
          aria-hidden
          className="grid size-24 place-items-center rounded-pill bg-primary-soft text-on-primary-soft"
        >
          {illustration}
        </div>
      ) : null}
      <h2 className="font-display text-2xl text-text">{title}</h2>
      {body ? <div className="text-base text-text-muted">{body}</div> : null}
      {children ? <div className="mt-2 flex flex-wrap justify-center gap-3">{children}</div> : null}
    </section>
  );
}
