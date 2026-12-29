'use client';

import { useMemo } from 'react';
import { useDirectory } from '@/lib/parse/media';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline } from '@/lib/parse/timeline';
import { useLocal } from '@/lib/storage/local';
import { knownCount, playable, readScores, scoresKey, type Face, type Scores } from './game';

export interface NameGameState {
  /** False when the organizers turned the game off. */
  on: boolean;
  /** Everyone else with a photo; empty while there are fewer than four. */
  faces: Face[];
  scores: Scores;
  known: number;
  storageKey: string;
}

/** The faces somebody can practise on a trip and how many they know; null while loading. */
export function useNameGame(tripId: string): NameGameState | null {
  const { userId } = useParseSession();
  const { data: timeline } = useTimeline(tripId);
  const { data: cards } = useDirectory(tripId);
  const storageKey = scoresKey(userId, tripId);
  const raw = useLocal(storageKey);
  const me = timeline?.me.memberId;
  const on = timeline?.trip.settings.nameGame !== false;
  return useMemo(() => {
    if (!cards || !me) return null;
    const faces = playable(
      cards
        .filter((c) => c.hasPhoto && c.id !== me)
        .map((c) => ({ id: c.id, name: c.displayName })),
    );
    const scores = readScores(raw);
    return { on, faces, scores, known: knownCount(faces, scores), storageKey };
  }, [cards, me, on, raw, storageKey]);
}
