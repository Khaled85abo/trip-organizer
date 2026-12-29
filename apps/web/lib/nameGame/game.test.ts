import { describe, expect, it } from 'vitest';
import {
  choicesFor,
  isKnown,
  isRight,
  knownCount,
  nextFace,
  playable,
  readScores,
  scored,
  type Scores,
} from './game';

const faces = ['Aino', 'Björn', 'Chadi', 'Dilek', 'Elena'].map((name) => ({
  id: name.toLowerCase(),
  name,
}));

/** The same numbers every time, spread over 0 to 1. */
const seeded = () => {
  let n = 7;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
};

describe('the name game', () => {
  it('needs four different names', () => {
    expect(playable(faces.slice(0, 3))).toEqual([]);
    expect(playable([...faces.slice(0, 3), { id: 'x', name: 'aino ' }])).toEqual([]);
    expect(playable([...faces.slice(0, 4), { id: 'x', name: ' ' }])).toHaveLength(4);
  });

  it('counts a face as known after two right answers in a row', () => {
    let scores: Scores = scored({}, 'aino', true);
    expect(isKnown(scores.aino)).toBe(false);
    scores = scored(scores, 'aino', false);
    scores = scored(scores, 'aino', true);
    expect(isKnown(scores.aino)).toBe(false);
    scores = scored(scores, 'aino', true);
    expect(isKnown(scores.aino)).toBe(true);
    expect(knownCount(faces, scores)).toBe(1);
    // Someone who left the trip no longer counts.
    expect(knownCount(faces.slice(1), scores)).toBe(0);
  });

  it('offers the right name among four, none twice', () => {
    const random = seeded();
    const twins = [...faces, { id: 'other', name: 'Aino' }];
    for (let i = 0; i < 50; i++) {
      const names = choicesFor(twins[0]!, twins, random);
      expect(names).toHaveLength(4);
      expect(new Set(names).size).toBe(4);
      expect(names.filter((n) => isRight(twins[0]!, n))).toHaveLength(1);
    }
  });

  it('brings back the faces got wrong most, never the one just shown', () => {
    const random = seeded();
    const scores: Scores = { chadi: { row: 0, wrong: 4 }, aino: { row: 3, wrong: 0 } };
    const seen: Record<string, number> = {};
    for (let i = 0; i < 2000; i++) {
      const face = nextFace(faces, scores, ['elena'], random)!;
      seen[face.id] = (seen[face.id] ?? 0) + 1;
    }
    expect(seen.elena).toBeUndefined();
    expect(seen.chadi!).toBeGreaterThan(seen.dilek! * 3);
    expect(seen.dilek!).toBeGreaterThan(seen.aino! * 2);
    expect(nextFace([faces[0]!], {}, ['aino'], random)?.id).toBe('aino');
    expect(nextFace([], {}, [], random)).toBeNull();
  });

  it('starts afresh when what the phone kept is unreadable', () => {
    expect(readScores(null)).toEqual({});
    expect(readScores('{oops')).toEqual({});
    expect(readScores('[1]')).toEqual({});
    expect(readScores('{"a":{"row":2,"wrong":-1},"b":null}')).toEqual({ a: { row: 2, wrong: 0 } });
  });
});
