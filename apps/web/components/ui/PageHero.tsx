import type { ReactNode } from 'react';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt, type ArtKind, type BubbleTone } from '@/components/art/ModuleArt';
import { cx } from '@/lib/cx';

/**
 * The top of a screen, after design/ ("Choose your lunch · A delicious meal
 * awaits!"): an illustration in a glossy bubble, a big title and a warm line
 * under it. Every screen of the app opens this way, the organizer's tools
 * included, so planning feels like the same place the members enjoy.
 */
export function PageHero({
  art,
  tone,
  eyebrow,
  title,
  tagline,
  actions,
  className,
}: {
  art: ArtKind;
  tone?: BubbleTone;
  /** A small line above the title, such as the module's name. */
  eyebrow?: ReactNode;
  title: ReactNode;
  tagline?: ReactNode;
  /** The screen's main action, under the title on phones and beside it on wide screens. */
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cx('flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6', className)}>
      <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-6">
        <Bubble tone={tone ?? artTone(art)} className="size-24 shrink-0 sm:size-32">
          <ModuleArt kind={art} />
        </Bubble>
        <div className="flex min-w-0 flex-col gap-1">
          {eyebrow ? (
            <p className="text-xs font-bold uppercase tracking-wider text-text-muted">{eyebrow}</p>
          ) : null}
          <h2 className="text-3xl font-extrabold leading-tight text-text sm:text-4xl">{title}</h2>
          {tagline ? <p className="text-base text-text-muted sm:text-lg">{tagline}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

/** A section's title and the one line that says what it is for ("Update your preferences"). */
export function SectionHeading({
  id,
  title,
  hint,
  action,
  as: Heading = 'h3',
  className,
}: {
  id?: string;
  title: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  as?: 'h2' | 'h3';
  className?: string;
}) {
  return (
    <div className={cx('flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-1', className)}>
      <div className="min-w-0">
        <Heading id={id} className="text-2xl font-extrabold text-text">
          {title}
        </Heading>
        {hint ? <p className="text-text-muted">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}
