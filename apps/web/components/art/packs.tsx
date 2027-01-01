'use client';

import { lazy, type ComponentType } from 'react';
import type { ArtKind } from './kinds';

/**
 * Illustrations in packs of their own: a member's trip with a sauna and a
 * boat should not load the magician and the go-kart. A pack is fetched when
 * the first of its drawings is shown, or ahead of time (`warmArt`) for the
 * trips a phone keeps. Without signal, a drawing that was never fetched is
 * left empty in its bubble rather than taking the page down.
 */
type Drawing = ComponentType;
type Pack = Record<string, Drawing>;

const nothing: Drawing = () => null;

const packs = {
  journeys: () => import('./live/journeys'),
  table: () => import('./live/table'),
  culture: () => import('./live/culture'),
  play: () => import('./live/play'),
  moves: () => import('./live/moves'),
  wild: () => import('./live/wild'),
  calm: () => import('./live/calm'),
  gather: () => import('./live/gather'),
};
type PackName = keyof typeof packs;

/** Which pack holds a drawing, and its name there. */
const drawnIn = {
  metro: ['journeys', 'Metro'],
  nightTrain: ['journeys', 'NightTrain'],
  cruise: ['journeys', 'Cruise'],
  campervan: ['journeys', 'Campervan'],
  scooter: ['journeys', 'Scooter'],
  signpost: ['journeys', 'Signpost'],
  suitcase: ['journeys', 'Suitcase'],
  balloon: ['journeys', 'Balloon'],
  pancakes: ['table', 'Pancakes'],
  iceCream: ['table', 'IceCream'],
  foodTruck: ['table', 'FoodTruck'],
  noodles: ['table', 'Noodles'],
  pizza: ['table', 'Pizza'],
  teapot: ['table', 'Teapot'],
  lantern: ['table', 'Lantern'],
  crayfish: ['table', 'Crayfish'],
  berries: ['table', 'Berries'],
  easel: ['culture', 'Easel'],
  festival: ['culture', 'Festival'],
  landmark: ['culture', 'Landmark'],
  oldTown: ['culture', 'OldTown'],
  lighthouse: ['culture', 'Lighthouse'],
  sanctuary: ['culture', 'Sanctuary'],
  ruins: ['culture', 'Ruins'],
  garden: ['culture', 'Garden'],
  planet: ['culture', 'Planet'],
  telescope: ['culture', 'Telescope'],
  viewpoint: ['culture', 'Viewpoint'],
  fireworks: ['culture', 'Fireworks'],
  key: ['play', 'Key'],
  chefHat: ['play', 'ChefHat'],
  karaoke: ['play', 'Karaoke'],
  quiz: ['play', 'Quiz'],
  dice: ['play', 'Dice'],
  arcade: ['play', 'Arcade'],
  miniGolf: ['play', 'MiniGolf'],
  goKart: ['play', 'GoKart'],
  waterSlide: ['play', 'WaterSlide'],
  treasure: ['play', 'Treasure'],
  magicHat: ['play', 'MagicHat'],
  pottery: ['play', 'Pottery'],
  disco: ['play', 'Disco'],
  climbing: ['moves', 'Climbing'],
  swimming: ['moves', 'Swimming'],
  running: ['moves', 'Running'],
  trophy: ['moves', 'Trophy'],
  skate: ['moves', 'Skate'],
  sled: ['moves', 'Sled'],
  husky: ['moves', 'Husky'],
  surf: ['moves', 'Surf'],
  snorkel: ['moves', 'Snorkel'],
  raft: ['moves', 'Raft'],
  horse: ['moves', 'Horse'],
  zipline: ['moves', 'Zipline'],
  archery: ['moves', 'Archery'],
  racket: ['moves', 'Racket'],
  moose: ['wild', 'Moose'],
  whale: ['wild', 'Whale'],
  tent: ['wild', 'Tent'],
  sunset: ['wild', 'Sunset'],
  farm: ['wild', 'Farm'],
  sprout: ['wild', 'Sprout'],
  yoga: ['calm', 'Yoga'],
  massage: ['calm', 'Massage'],
  hammock: ['calm', 'Hammock'],
  hotTub: ['calm', 'HotTub'],
  penguin: ['calm', 'Penguin'],
  puzzle: ['gather', 'Puzzle'],
  badge: ['gather', 'Badge'],
  wave: ['gather', 'WavingHand'],
  birthday: ['gather', 'Birthday'],
  gift: ['gather', 'Gift'],
  polaroids: ['gather', 'Polaroids'],
  iceCube: ['gather', 'IceCube'],
} as const satisfies Partial<Record<ArtKind, readonly [PackName, string]>>;
export type PackedArt = keyof typeof drawnIn;

const load = async (kind: PackedArt): Promise<Drawing> => {
  const [pack, name] = drawnIn[kind];
  const drawings = (await packs[pack]()) as unknown as Pack;
  return drawings[name]!;
};

export const packedArt = Object.fromEntries(
  (Object.keys(drawnIn) as PackedArt[]).map((kind) => [
    kind,
    lazy(async () => ({ default: await load(kind).catch(() => nothing) })),
  ]),
) as unknown as Record<PackedArt, Drawing>;

/** Fetches the packs these drawings are in, for a page that will need them without signal. */
export function warmArt(kinds: Iterable<ArtKind>) {
  const wanted = new Set<PackName>();
  for (const kind of kinds) if (kind in drawnIn) wanted.add(drawnIn[kind as PackedArt][0]);
  for (const pack of wanted) void packs[pack]().catch(() => undefined);
}
