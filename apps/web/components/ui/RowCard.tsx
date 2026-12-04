import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt, type ArtKind, type BubbleTone } from '@/components/art/ModuleArt';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';

/**
 * One row of design/'s "Update your preferences" list: something to look at
 * on the start side (an illustration, an icon, a photo), a title and a short
 * line, and on the end side a value, a status or a chevron. A whole row that
 * leads somewhere is one link or button; rows with several controls pass
 * them as `trailing` and stay a plain container.
 */
export function RowCard({
  leading,
  title,
  subtitle,
  meta,
  trailing,
  href,
  onClick,
  label,
  chevron,
  className,
  children,
}: {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** A small line above the title (a time, a type). */
  meta?: ReactNode;
  trailing?: ReactNode;
  href?: string;
  onClick?: () => void;
  /** Accessible name when the row is a link or button and the title alone is not enough. */
  label?: string;
  /** Show a chevron at the end. On by default for links and buttons. */
  chevron?: boolean;
  className?: string;
  /** Extra content under the row (hints, chips), inside the same card. */
  children?: ReactNode;
}) {
  const interactive = Boolean(href || onClick);
  const showChevron = chevron ?? interactive;
  const body = (
    <>
      {leading ? <span className="shrink-0">{leading}</span> : null}
      <span className="flex min-w-0 flex-1 flex-col">
        {meta ? <span className="text-sm text-text-muted">{meta}</span> : null}
        <span className="font-bold leading-snug text-text">{title}</span>
        {subtitle ? <span className="text-sm text-text-muted">{subtitle}</span> : null}
      </span>
    </>
  );
  const rowClass = cx(
    'flex min-h-16 min-w-0 flex-1 items-center gap-3 text-start sm:gap-4',
    interactive && 'rounded-control outline-offset-4',
  );
  return (
    <div
      className={cx(
        'card flex flex-col gap-3 px-4 py-3 sm:px-5',
        interactive && 'transition-[transform,box-shadow] duration-150 hover:shadow-raised',
        className,
      )}
    >
      <div className="flex items-center gap-2">
        {href ? (
          <Link href={href} aria-label={label} className={rowClass}>
            {body}
          </Link>
        ) : onClick ? (
          <button type="button" onClick={onClick} aria-label={label} className={rowClass}>
            {body}
          </button>
        ) : (
          <div className={rowClass}>{body}</div>
        )}
        {trailing ? <div className="flex shrink-0 items-center gap-1">{trailing}</div> : null}
        {showChevron ? (
          <ChevronRight aria-hidden className="size-5 shrink-0 text-text-muted rtl:-scale-x-100" />
        ) : null}
      </div>
      {children}
    </div>
  );
}

/** A small illustration in its bubble, for the start of a row. */
export function RowArt({
  art,
  tone,
  muted,
  className,
  children,
}: {
  art?: ArtKind;
  tone?: BubbleTone;
  muted?: boolean;
  className?: string;
  /** Instead of `art`, any illustration (ModuleArt for an activity). */
  children?: ReactNode;
}) {
  return (
    <Bubble
      tone={tone ?? (art ? artTone(art) : 'sky')}
      muted={muted}
      className={cx('size-14', className)}
    >
      {children ?? (art ? <ModuleArt kind={art} /> : null)}
    </Bubble>
  );
}
