'use client';

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { SceneState } from '@trip-organizer/shared';
import type { ArtKind } from '@/components/art/ModuleArt';
import { takeTurn } from '@/lib/voice/turn';
import { startSoundscape, type Soundscape } from './engine';
import { heard, mixFor, placeOfArt, type SoundKind, type SoundPlace } from './layers';

/** It ends by itself, for somebody who fell asleep to it. */
const LONGEST_MS = 20 * 60_000;

const never = () => () => undefined;

export type SoundChoice = SoundPlace | 'step';

export interface SoundscapeControl {
  /** The phone can make sounds at all. */
  available: boolean;
  playing: boolean;
  choice: SoundChoice;
  choose: (choice: SoundChoice) => void;
  start: () => void;
  stop: () => void;
  /** What is heard, or would be, the loudest first. */
  sounds: SoundKind[];
}

/**
 * *Listen to the place* (docs/plans/in-good-company.md, section 5): off until
 * it is tapped, every time. It follows the step in focus, and stops when its
 * component goes away, when the app is no longer in front, and after twenty
 * minutes.
 */
export function useSoundscape(state: SceneState | null, art: ArtKind | null): SoundscapeControl {
  const available = useSyncExternalStore(
    never,
    () => 'AudioContext' in window,
    () => false,
  );
  const [choice, choose] = useState<SoundChoice>('step');
  const [playing, setPlaying] = useState(false);
  const on = useRef<{ ctx: AudioContext; sound: Soundscape; done: () => void } | null>(null);
  const mix = state ? mixFor(choice === 'step' ? placeOfArt(art) : choice, state) : {};

  const stop = useCallback(() => {
    const own = on.current;
    on.current = null;
    setPlaying(false);
    if (!own) return;
    own.done();
    void own.sound.stop().then(() => own.ctx.close());
  }, []);
  const start = () => {
    if (on.current) return;
    const ctx = new AudioContext();
    // Phones start a context asleep, and wake it only while a tap is handled.
    void ctx.resume();
    // A voice message that is played, or recorded, is not talked over.
    on.current = { ctx, sound: startSoundscape(ctx, mix), done: takeTurn(stop) };
    setPlaying(true);
  };

  const follow = useEffectEvent(() => on.current?.sound.set(mix));
  const key = JSON.stringify(mix);
  useEffect(() => follow(), [key]);

  useEffect(() => {
    if (!playing) return;
    const longest = window.setTimeout(stop, LONGEST_MS);
    const hidden = () => document.hidden && stop();
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', stop);
    return () => {
      window.clearTimeout(longest);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', stop);
      stop();
    };
  }, [playing, stop]);

  return { available, playing, choice, choose, start, stop, sounds: heard(mix) };
}
