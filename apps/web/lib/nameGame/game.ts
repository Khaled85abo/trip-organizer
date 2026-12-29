/**
 * The name game's rules (docs/plans/quiet-helpers.md, section 4): which face
 * comes next, which names stand beside the right one, and when a face counts
 * as known. How far somebody got stays on their phone.
 */
export interface Face {
  id: string;
  name: string;
}

export interface FaceScore {
  /** Right answers in a row. */
  row: number;
  /** Wrong answers in all, so the hard faces come back more often. */
  wrong: number;
}
export type Scores = Record<string, FaceScore>;

export const NAME_CHOICES = 4;
export const KNOWN_AFTER = 2;
export const ROUND_SECONDS = 60;

/** Names as people read them: "Åsa " and "åsa" are the same answer. */
const plain = (name: string) => name.trim().toLocaleLowerCase();

/** Only faces with a name; the game needs four different ones. */
export function playable(faces: readonly Face[]): Face[] {
  const named = faces.filter((f) => plain(f.name));
  return new Set(named.map((f) => plain(f.name))).size >= NAME_CHOICES ? named : [];
}

export const isKnown = (score: FaceScore | undefined) => (score?.row ?? 0) >= KNOWN_AFTER;

export const knownCount = (faces: readonly Face[], scores: Scores) =>
  faces.filter((f) => isKnown(scores[f.id])).length;

/** How likely a face is to come next: the ones got wrong most, then the new ones. */
export function weightOf(score: FaceScore | undefined): number {
  if (isKnown(score)) return 0.25;
  return 1 + Math.min(score?.wrong ?? 0, 5);
}

/** The next face, never one of those just shown when there are others. */
export function nextFace(
  faces: readonly Face[],
  scores: Scores,
  justShown: readonly string[],
  random: () => number = Math.random,
): Face | null {
  const rest = faces.filter((f) => !justShown.includes(f.id));
  const from = rest.length ? rest : faces;
  let left = random() * from.reduce((sum, f) => sum + weightOf(scores[f.id]), 0);
  for (const face of from) {
    left -= weightOf(scores[face.id]);
    if (left < 0) return face;
  }
  return from.at(-1) ?? null;
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** The right name and three others, no name twice, in any order. */
export function choicesFor(
  face: Face,
  faces: readonly Face[],
  random: () => number = Math.random,
): string[] {
  const names = new Map([[plain(face.name), face.name]]);
  for (const other of shuffled(faces, random)) {
    if (names.size >= NAME_CHOICES) break;
    if (!names.has(plain(other.name))) names.set(plain(other.name), other.name);
  }
  return shuffled([...names.values()], random);
}

export const isRight = (face: Face, name: string) => plain(face.name) === plain(name);

export function scored(scores: Scores, id: string, right: boolean): Scores {
  const before = scores[id] ?? { row: 0, wrong: 0 };
  return {
    ...scores,
    [id]: right ? { ...before, row: before.row + 1 } : { row: 0, wrong: before.wrong + 1 },
  };
}

export const scoresKey = (userId: string, tripId: string) => `to_names:${userId}:${tripId}`;

/** What the phone kept; anything unreadable starts the game afresh. */
export function readScores(raw: string | null): Scores {
  if (!raw) return {};
  try {
    const kept: unknown = JSON.parse(raw);
    if (!kept || typeof kept !== 'object' || Array.isArray(kept)) return {};
    const count = (n: unknown) =>
      typeof n === 'number' && Number.isInteger(n) && n > 0 ? Math.min(n, 999) : 0;
    return Object.fromEntries(
      Object.entries(kept)
        .filter(([, s]) => s && typeof s === 'object')
        .map(([id, s]: [string, { row?: unknown; wrong?: unknown }]) => [
          id,
          { row: count(s.row), wrong: count(s.wrong) },
        ]),
    );
  } catch {
    return {};
  }
}
