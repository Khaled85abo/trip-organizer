import type { ReactNode } from 'react';
import { Bubble } from '@/components/art/Bubble';
import { artTone, type ArtKind } from '@/components/art/kinds';
import { ModuleArt } from '@/components/art/ModuleArt';
import type { GuideScene as Scene } from '@/lib/guide/chapters';
import { GuideScene } from './GuideScene';

/**
 * The top of a guide page: a painted band with the skyline in view, and the
 * title on a card that overlaps its lower edge, so the painting stays seen.
 */
export function GuideHeader({
  scene,
  art,
  eyebrow,
  title,
  tagline,
  large = false,
}: {
  scene: Scene;
  art?: ArtKind;
  eyebrow?: ReactNode;
  title: ReactNode;
  tagline?: ReactNode;
  large?: boolean;
}) {
  return (
    <header className="relative">
      <GuideScene scene={scene} className={large ? 'h-56 sm:h-72' : 'h-44 sm:h-60'} />
      <div className="card relative mx-3 -mt-14 flex items-center gap-4 p-4 sm:mx-6 sm:-mt-16 sm:p-5">
        {art ? (
          <Bubble tone={artTone(art)} className="size-16 shrink-0 sm:size-20">
            <ModuleArt kind={art} />
          </Bubble>
        ) : null}
        <div className="flex min-w-0 flex-col gap-0.5">
          {eyebrow ? (
            <p className="flex flex-wrap items-center gap-x-2 text-xs font-extrabold uppercase tracking-wider text-text-muted">
              {eyebrow}
            </p>
          ) : null}
          <h1
            className={
              large
                ? 'text-4xl font-extrabold leading-tight text-text sm:text-5xl'
                : 'text-2xl font-extrabold leading-tight text-text sm:text-3xl'
            }
          >
            {title}
          </h1>
          {tagline ? <p className="text-text-muted sm:text-lg">{tagline}</p> : null}
        </div>
      </div>
    </header>
  );
}
