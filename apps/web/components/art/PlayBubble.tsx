'use client';

import { useState } from 'react';
import { Bubble } from './Bubble';
import { artTone, ModuleArt, type ArtKind, type BubbleTone } from './ModuleArt';
import { Sparks } from './Sparks';

/**
 * An illustration at the top of a screen that does a trick when it is tapped
 * (docs/plans/playful-planning.md, section 4): a jump, a twirl or a wobble, by
 * turns, with a burst of stars. A bit of fun and nothing else: it is
 * decoration, so it has no name, no key press and says nothing.
 */
const tricks = ['jump', 'twirl', 'wobble'] as const;

export function PlayBubble({
  kind,
  tone,
  active,
  muted,
  live = true,
  className,
}: {
  kind: ArtKind;
  tone?: BubbleTone;
  active?: boolean;
  muted?: boolean;
  live?: boolean;
  className?: string;
}) {
  const [turn, setTurn] = useState(0);
  const [playing, setPlaying] = useState(false);
  const play = () => {
    if (playing) return;
    setTurn((n) => n + 1);
    setPlaying(true);
  };
  return (
    <span
      aria-hidden
      onClick={play}
      className="relative inline-grid shrink-0 cursor-pointer select-none [-webkit-tap-highlight-color:transparent]"
    >
      <span
        className="trick grid"
        data-trick={playing ? tricks[(turn - 1) % tricks.length] : undefined}
        onAnimationEnd={(e) => e.target === e.currentTarget && setPlaying(false)}
      >
        <Bubble tone={tone ?? artTone(kind)} active={active} muted={muted} className={className}>
          <ModuleArt kind={kind} live={live} />
        </Bubble>
      </span>
      {playing ? <Sparks /> : null}
    </span>
  );
}
