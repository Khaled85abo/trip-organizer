import type { ReactNode } from 'react';
import { Bubble } from '@/components/art/Bubble';
import { artTone, type ArtKind } from '@/components/art/kinds';
import { ModuleArt } from '@/components/art/ModuleArt';
import type { GuideScene as Scene } from '@/lib/guide/topics';
import { cx } from '@/lib/cx';
import { GuideScene } from './GuideScene';

/**
 * The top of a guide page: a painted band with the skyline in view, and the
 * title on a card that overlaps its lower edge, so the painting stays seen.
 * Low on a topic, where the reader wants the answer; `large` on the way in.
 */
export function GuideHeader({
  scene,
  art,
  title,
  summary,
  large = false,
}: {
  scene: Scene;
  art?: ArtKind;
  title: ReactNode;
  summary?: ReactNode;
  large?: boolean;
}) {
  return (
    <header className="relative">
      <GuideScene scene={scene} className={large ? 'h-48 sm:h-64' : 'h-28 sm:h-36'} />
      <div className="card guide-title relative mx-3 -mt-12 flex items-center gap-4 p-4 sm:mx-6 sm:-mt-14 sm:p-5">
        {art ? (
          <Bubble tone={artTone(art)} className="size-14 shrink-0 sm:size-20">
            <ModuleArt kind={art} />
          </Bubble>
        ) : null}
        <div className="flex min-w-0 flex-col gap-1">
          <h1
            className={cx(
              'font-extrabold leading-tight text-text',
              large ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-3xl',
            )}
          >
            {title}
          </h1>
          {summary ? <p className="text-text-muted sm:text-lg">{summary}</p> : null}
        </div>
      </div>
    </header>
  );
}
