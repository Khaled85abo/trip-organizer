import type { ModuleType } from './registry';
import {
  moduleArtKindOf,
  stepKinds,
  type StepArt,
  type StepCategory,
  type StepKind,
  type StepKindId,
} from './steps';

/**
 * Planning as a game (docs/plans/playful-planning.md): the cards an organizer
 * rolls for, the flavours a trip collects, and the cards members put a heart
 * on. Pure: chance comes in from outside, so a test can hold the die.
 */
const kinds: readonly StepKind[] = stepKinds;

// --- What can be an idea ----------------------------------------------------------

/** Steps every trip has, or that say nothing about what a group would enjoy. */
const practical: ReadonlySet<string> = new Set<StepKindId>([
  'breakfast',
  'lunch',
  'packedLunch',
  'dinner',
  'tickets',
  'freeTime',
  'welcome',
  'registration',
  'safety',
  'meeting',
  'workshop',
  'hotel',
  'checkOut',
  'groupPhoto',
  'farewell',
  'custom',
  // Belong to somebody's day or a certain month: found in the gallery, never dealt by chance.
  'birthday',
  'iftar',
]);

/** Not for every group: found in the gallery, never dealt by chance. */
const forSome: ReadonlySet<string> = new Set<StepKindId>(['wineTasting', 'afterWork']);

/** What the die can deal. */
export const ideaKinds: readonly StepKind[] = kinds.filter(
  (k) => k.category !== 'travel' && !practical.has(k.id) && !forSome.has(k.id),
);

/**
 * What members can put a heart on. A place of worship is left out: a heart
 * there would say something about a person's faith.
 */
export const wishKinds: readonly StepKind[] = ideaKinds.filter((k) => k.id !== 'placeOfWorship');

export function isWishKind(id: unknown): id is StepKindId {
  return wishKinds.some((k) => k.id === id);
}

// --- Seasons ----------------------------------------------------------------------

/** How far from the equator an idea needs to be: snow, and the northern lights. */
const minLatitude: Partial<Record<string, number>> = {
  skiing: 35,
  iceSkating: 35,
  sledding: 40,
  dogSledding: 50,
  northernLights: 55,
};
const TROPICS = 23.5;

/** Whether a kind belongs to this month (1–12) at this latitude; the north when it is unknown. */
export function inSeason(kind: StepKind, month: number, latitude: number | null = null): boolean {
  if (latitude !== null && Math.abs(latitude) < (minLatitude[kind.id] ?? 0)) return false;
  if (!kind.months) return true;
  // Near the equator every month is warm, and the nights are always dark.
  if (latitude !== null && Math.abs(latitude) < TROPICS) return true;
  const [from, to] = kind.months;
  const m = latitude !== null && latitude < 0 ? ((month + 5) % 12) + 1 : month;
  return from <= to ? m >= from && m <= to : m >= from || m <= to;
}

// --- The trip's flavours ------------------------------------------------------------

/** What a trip can taste of. Getting there is no flavour: every trip has it. */
export const flavours = [
  'food',
  'sights',
  'experiences',
  'active',
  'outdoors',
  'wellbeing',
  'together',
] as const satisfies readonly StepCategory[];
export type Flavour = (typeof flavours)[number];

const meals: ReadonlySet<string> = new Set(['breakfast', 'lunch', 'packedLunch', 'dinner']);
const flavourOfArt = new Map<StepArt, Flavour>();
for (const k of kinds) {
  if (k.category === 'travel' || flavourOfArt.has(k.art)) continue;
  if (practical.has(k.id) && !meals.has(k.id) && k.id !== 'birthday' && k.id !== 'iftar') continue;
  flavourOfArt.set(k.art, k.category);
}

interface StepLike {
  type: ModuleType;
  config?: unknown;
  art?: StepArt | null;
  status?: string;
}

const artOf = (step: StepLike): StepArt => step.art ?? moduleArtKindOf(step.type, step.config);

/** The flavour a step adds to its trip; null for a journey, a briefing or a meeting point. */
export function flavourOf(step: StepLike): Flavour | null {
  if (step.type === 'transport' || step.type === 'gathering' || step.type === 'briefing')
    return null;
  if (step.type === 'meal') return 'food';
  return flavourOfArt.get(artOf(step)) ?? null;
}

/** How many steps of each flavour a trip has; cancelled steps taste of nothing. */
export function tripFlavours(steps: readonly StepLike[]): Record<Flavour, number> {
  const mix = Object.fromEntries(flavours.map((f) => [f, 0])) as Record<Flavour, number>;
  for (const step of steps) {
    const f = step.status === 'cancelled' ? null : flavourOf(step);
    if (f) mix[f] += 1;
  }
  return mix;
}

// --- What goes well after what ------------------------------------------------------

const after: Partial<Record<StepArt, readonly StepKindId[]>> = {
  hiking: ['sauna', 'hotSprings', 'barbecue', 'rest'],
  climbing: ['hotSprings', 'pizzaNight', 'massage'],
  ski: ['sauna', 'hotSprings', 'pizzaNight', 'boardGames'],
  skate: ['fika', 'hotSprings', 'pizzaNight'],
  sled: ['fika', 'campfire', 'sauna'],
  husky: ['sauna', 'campfire', 'northernLights'],
  kayak: ['picnic', 'sauna', 'barbecue'],
  raft: ['barbecue', 'campfire', 'hotSprings'],
  surf: ['iceCream', 'barbecue', 'sunset'],
  snorkel: ['iceCream', 'rest', 'sunset'],
  swimming: ['iceCream', 'picnic', 'sauna'],
  beach: ['iceCream', 'sunset', 'barbecue'],
  bike: ['iceCream', 'picnic', 'massage'],
  running: ['coldDip', 'brunch', 'yoga'],
  horse: ['campfire', 'picnic', 'farmVisit'],
  zipline: ['picnic', 'iceCream', 'campfire'],
  golf: ['afternoonTea', 'massage', 'galaDinner'],
  racket: ['hotSprings', 'pizzaNight'],
  sauna: ['coldDip', 'barbecue', 'stargazing'],
  hotTub: ['rest', 'galaDinner', 'stargazing'],
  penguin: ['sauna', 'brunch'],
  spa: ['rest', 'afternoonTea', 'galaDinner'],
  yoga: ['brunch', 'garden', 'massage'],
  museum: ['fika', 'oldTown', 'afternoonTea'],
  easel: ['fika', 'pottery', 'oldTown'],
  castle: ['afternoonTea', 'garden', 'oldTown'],
  ruins: ['picnic', 'viewpoint', 'iceCream'],
  landmark: ['foodMarket', 'viewpoint', 'photoChallenge'],
  oldTown: ['fika', 'foodTour', 'treasureHunt'],
  garden: ['afternoonTea', 'picnic', 'gallery'],
  viewpoint: ['iceCream', 'picnic', 'sunset'],
  lighthouse: ['picnic', 'whaleWatching', 'sunset'],
  planet: ['stargazing', 'pizzaNight'],
  zoo: ['iceCream', 'picnic', 'photoChallenge'],
  aquarium: ['iceCream', 'waterPark', 'snorkelling'],
  ferris: ['pizzaNight', 'fireworks', 'arcade'],
  waterSlide: ['pizzaNight', 'iceCream', 'cinema'],
  bowling: ['pizzaNight', 'arcade', 'karaoke'],
  arcade: ['pizzaNight', 'bowling'],
  key: ['pizzaNight', 'quizNight', 'boardGames'],
  treasure: ['picnic', 'awards', 'iceCream'],
  chefHat: ['boardGames', 'oldTown', 'quizNight'],
  noodles: ['oldTown', 'karaoke', 'fireworks'],
  meal: ['oldTown', 'garden', 'museum'],
  coffee: ['oldTown', 'gallery', 'boardGames'],
  dinner: ['danceNight', 'stargazing', 'quizNight', 'theatre'],
  grill: ['campfire', 'teamGames', 'sunset'],
  picnic: ['teamGames', 'garden', 'rest'],
  pizza: ['cinema', 'boardGames', 'karaoke'],
  campfire: ['stargazing', 'northernLights', 'camping'],
  sunset: ['campfire', 'stargazing', 'fireworks'],
  tent: ['campfire', 'stargazing', 'hiking'],
  whale: ['picnic', 'lighthouse', 'rest'],
  berries: ['cookingClass', 'fika', 'campfire'],
  farm: ['picnic', 'cookingClass', 'horseRiding'],
  hotel: ['oldTown', 'sunset', 'icebreaker'],
  chart: ['teamBuilding', 'escapeRoom', 'fika'],
  workshop: ['teamBuilding', 'fika', 'escapeRoom'],
  iceCube: ['treasureHunt', 'teamGames', 'quizNight'],
  trophy: ['barbecue', 'danceNight', 'iceCream'],
  plane: ['oldTown', 'foodMarket', 'rest'],
  ferry: ['oldTown', 'lighthouse', 'beach'],
};

/** What goes well after a step, by its look. */
export function goesWellAfter(art: StepArt | null | undefined): readonly StepKindId[] {
  return (art && after[art]) || [];
}

// --- Rolling for ideas ----------------------------------------------------------------

export const ideaReasons = ['wish', 'after', 'flavour', 'season', 'surprise'] as const;
/** Why a card was dealt: it says so on the card. */
export type IdeaReason = (typeof ideaReasons)[number];

export interface Idea {
  kind: StepKind;
  reason: IdeaReason;
  /** How many members put a heart on it. */
  hearts: number;
}

export interface RollInput {
  /** The trip's steps so far: what is there already is not dealt again. */
  steps: readonly StepLike[];
  /** The day's last step, for what goes well after it. */
  last?: StepLike | null;
  /** The day's month, 1–12. */
  month: number;
  latitude?: number | null;
  /** Hearts by kind, from the members' wish cards. */
  hearts?: Readonly<Record<string, number>>;
  /** The cards on the table: rolling again brings others. */
  not?: readonly string[];
  count?: number;
  /** From 0 up to 1, like `Math.random`. */
  random: () => number;
}

function pick<T>(list: readonly T[], random: () => number, weight: (item: T) => number = () => 1) {
  let left = random() * list.reduce((sum, item) => sum + weight(item), 0);
  for (const item of list) {
    left -= weight(item);
    if (left < 0) return item;
  }
  return list.at(-1);
}

/**
 * Deals idea cards for a day: first something the members wish for, then
 * something that goes well after the day's last step, then a flavour the trip
 * has not tasted yet, and chance for the rest. Each from another category
 * while there are enough, so a hand is never three kinds of ice.
 */
export function rollIdeas(input: RollInput): Idea[] {
  const { steps, last, month, latitude = null, hearts = {}, not = [], count = 3, random } = input;
  const there = new Set(steps.filter((s) => s.status !== 'cancelled').map(artOf));
  const season = ideaKinds.filter((k) => inSeason(k, month, latitude));
  const fresh = season.filter((k) => !not.includes(k.id) && !there.has(k.art));
  const pool = fresh.length >= count ? fresh : season.filter((k) => !not.includes(k.id));
  const mix = tripFlavours(steps);
  const suits = goesWellAfter(last ? artOf(last) : null) as readonly string[];
  const heartsOf = (k: StepKind) => hearts[k.id] ?? 0;

  const tests: [IdeaReason, (k: StepKind) => boolean][] = [
    ['wish', (k) => heartsOf(k) > 0],
    ['after', (k) => suits.includes(k.id)],
    ['flavour', (k) => mix[k.category as Flavour] === 0],
    ['season', (k) => Boolean(k.months)],
    ['surprise', () => true],
  ];
  const hand: Idea[] = [];
  const free = () => pool.filter((k) => !hand.some((h) => h.kind.id === k.id));
  const deal = (reason: IdeaReason, test: (k: StepKind) => boolean) => {
    const fits = free().filter(test);
    const other = fits.filter((k) => !hand.some((h) => h.kind.category === k.category));
    const kind = pick(other.length ? other : fits, random, (k) => 1 + heartsOf(k) * 2);
    if (kind) hand.push({ kind, reason, hearts: heartsOf(kind) });
  };
  for (const [reason, test] of tests) if (hand.length < count) deal(reason, test);
  while (hand.length < count && free().length) deal('surprise', () => true);
  return hand;
}

// --- Wish cards --------------------------------------------------------------------------

/** How many cards a member gets at a time: a minute's fun, not a survey. */
export const WISH_HAND = 8;

/** The same shuffle for the same seed: a member who comes back finds the deck as they left it. */
function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The cards a member has not answered, in season, shuffled their own way (so
 * every card is seen by somebody) and by turns from each category.
 */
export function wishDeck(input: {
  seed: string;
  answered: ReadonlySet<string>;
  month: number;
  latitude?: number | null;
}): StepKind[] {
  const { seed, answered, month, latitude = null } = input;
  const random = seededRandom(seed);
  const shuffled = wishKinds
    .filter((kind) => inSeason(kind, month, latitude))
    .map((kind) => ({ kind, at: random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ kind }) => kind);
  const seen = new Map<string, number>();
  return shuffled
    .map((kind, i) => {
      const turn = seen.get(kind.category) ?? 0;
      seen.set(kind.category, turn + 1);
      return { kind, turn, i };
    })
    .sort((a, b) => a.turn - b.turn || a.i - b.i)
    .map(({ kind }) => kind)
    .filter((k) => !answered.has(k.id));
}

/** Hearts by kind, the most loved first. */
export function topWishes(hearts: Readonly<Record<string, number>>, max = 12) {
  return wishKinds
    .map((kind) => ({ kind, hearts: hearts[kind.id] ?? 0 }))
    .filter((w) => w.hearts > 0)
    .sort((a, b) => b.hearts - a.hearts)
    .slice(0, max);
}
