import { plainName } from './earlier';
import type { FunFactPrompt } from './schemas/media';

/**
 * Common ground (docs/plans/in-good-company.md, section 2): what the reader
 * shares with somebody else, from what both chose to show on their cards.
 * Worked out on the reader's own phone and always about the reader: never two
 * others, never a count.
 */
export const interests = [
  'hiking',
  'climbing',
  'cycling',
  'running',
  'swimming',
  'skiing',
  'football',
  'dancing',
  'yoga',
  'sailing',
  'fishing',
  'camping',
  'gardening',
  'pets',
  'birds',
  'photography',
  'drawing',
  'crafts',
  'building',
  'cooking',
  'baking',
  'coffee',
  'reading',
  'films',
  'playingMusic',
  'singing',
  'boardGames',
  'videoGames',
  'puzzles',
  'history',
  'museums',
  'languages',
  'stars',
  'technology',
] as const;
export type Interest = (typeof interests)[number];
export const MAX_INTERESTS = 8;

/** The prompts whose answers two people can have alike. */
const sharedPrompts = ['dreamDestination', 'hometown', 'favouriteSnack'] as const;
export type SharedPrompt = (typeof sharedPrompts)[number];

/** What a card says that others may talk about. */
export interface CardFacts {
  id: string;
  interests: readonly Interest[];
  funFacts: Partial<Record<FunFactPrompt, string>>;
}

export interface InCommon {
  interests: Interest[];
  /** Prompts both answered alike, with the other's own words. */
  answers: { prompt: SharedPrompt; answer: string }[];
}

export function inCommon(me: CardFacts, other: CardFacts): InCommon {
  return {
    interests: interests.filter((i) => me.interests.includes(i) && other.interests.includes(i)),
    answers: sharedPrompts.flatMap((prompt) => {
      const [mine, theirs] = [me.funFacts[prompt], other.funFacts[prompt]];
      const alike = mine && theirs && plainName(mine) && plainName(mine) === plainName(theirs);
      return alike ? [{ prompt, answer: theirs }] : [];
    }),
  };
}

export type Topic = { memberId: string } & (
  | { kind: 'interests'; interests: Interest[] }
  | { kind: 'answer'; prompt: SharedPrompt; answer: string }
  /** What somebody wrote under *Ask me about*. */
  | { kind: 'ask'; about: string }
);

/** The same order all evening on one phone, another on the next: FNV-1a over the words. */
function order(seed: string): number {
  let hash = 0x811c9dc5;
  for (const c of seed) hash = Math.imul(hash ^ c.codePointAt(0)!, 0x01000193);
  return hash >>> 0;
}

/**
 * Things to talk about with these people, one each before anybody comes a
 * second time: what is shared first, then what they offered to be asked.
 */
export function talkTopics(me: CardFacts, others: readonly CardFacts[], seed: string): Topic[] {
  const shuffled = others
    .filter((o) => o.id !== me.id)
    .sort((a, b) => order(seed + a.id) - order(seed + b.id));
  const shared: Topic[] = [];
  const more: Topic[] = [];
  const asks: Topic[] = [];
  for (const other of shuffled) {
    const common = inCommon(me, other);
    const theirs: Topic[] = common.answers.map((a) => ({
      kind: 'answer',
      memberId: other.id,
      ...a,
    }));
    if (common.interests.length)
      theirs.unshift({ kind: 'interests', memberId: other.id, interests: common.interests });
    if (theirs[0]) shared.push(theirs[0]);
    more.push(...theirs.slice(1));
    const about = other.funFacts.askMeAbout?.trim();
    if (about) asks.push({ kind: 'ask', memberId: other.id, about });
  }
  return [...shared, ...asks, ...more];
}
