import type { SceneState, WeatherCondition } from '@trip-organizer/shared';
import type { ArtKind } from '@/components/art/ModuleArt';

/**
 * What a place sounds like (docs/plans/in-good-company.md, section 5): which
 * sounds, how loud, for a step's look and its weather. Pure; engine.ts makes
 * them out of noise and tones.
 */
export const soundPlaces = ['water', 'nature', 'town'] as const;
export type SoundPlace = (typeof soundPlaces)[number];

export const soundKinds = [
  'waves',
  'gulls',
  'leaves',
  'birds',
  'crickets',
  'town',
  'rain',
  'thunder',
  'wind',
  'horn',
] as const;
export type SoundKind = (typeof soundKinds)[number];
/** How loud each sound is, from 0 to 1; a kind that is missing is silent. */
export type SoundMix = Partial<Record<SoundKind, number>>;

const waterArt: readonly ArtKind[] = [
  'ferry',
  'sailboat',
  'kayak',
  'beach',
  'aquarium',
  'sauna',
  'cruise',
  'lighthouse',
  'penguin',
  'raft',
  'snorkel',
  'sunset',
  'surf',
  'swimming',
  'whale',
];
const natureArt: readonly ArtKind[] = [
  'hiking',
  'birdwatching',
  'campfire',
  'binoculars',
  'zoo',
  'walk',
  'bike',
  'aurora',
  'cableCar',
  'balloon',
  'berries',
  'farm',
  'garden',
  'hammock',
  'horse',
  'husky',
  'moose',
  'sled',
  'sprout',
  'telescope',
  'tent',
  'viewpoint',
  'zipline',
];

/** Where a step is, by the look the organizers gave it; a town when nothing says otherwise. */
export function placeOfArt(art: ArtKind | null): SoundPlace {
  if (art && waterArt.includes(art)) return 'water';
  if (art && natureArt.includes(art)) return 'nature';
  return 'town';
}

const wet: readonly WeatherCondition[] = ['rain', 'sleet', 'thunderstorm'];
const rainLevel = { light: 0.35, moderate: 0.6, heavy: 0.9 } as const;

export function mixFor(
  place: SoundPlace,
  {
    condition,
    light,
    glow,
    season,
    intensity,
    windMs,
    tempC,
  }: Pick<SceneState, 'condition' | 'light' | 'glow' | 'season' | 'intensity' | 'windMs' | 'tempC'>,
): SoundMix {
  const night = light === 'night';
  const raining = wet.includes(condition);
  const heavy = (raining || condition === 'snow') && intensity === 'heavy';
  // From a breath of air at 3 m/s to a gale at 15.
  const blow = Math.min(1, Math.max(0, (windMs - 3) / 12));
  // Snow swallows sound: everything under it is quieter, and nothing sings.
  const hush = condition === 'snow' ? 0.5 : 1;
  const calm = !raining && condition !== 'snow' && blow < 0.75;
  const mix: SoundMix = {};

  if (place === 'water') {
    mix.waves = (0.45 + 0.4 * blow) * hush;
    if (!night && calm && season !== 'winter') mix.gulls = 0.4;
    if (condition === 'fog') mix.horn = 0.35;
  }
  if (place === 'nature') {
    if (season !== 'winter') mix.leaves = (0.15 + 0.45 * blow) * hush;
    if (!night && calm && season !== 'winter') {
      // Loudest in spring and in the first light.
      const singing = season === 'spring' ? 0.6 : season === 'summer' ? 0.5 : 0.3;
      mix.birds = glow ? singing + 0.15 : singing;
    }
  }
  if (place === 'town') {
    mix.town = (night ? 0.3 : 0.55) * hush;
    if (!night && calm && season === 'spring') mix.birds = 0.25;
  }
  if (place !== 'town' && night && season === 'summer' && tempC >= 12 && calm) mix.crickets = 0.35;
  if (raining) mix.rain = rainLevel[intensity ?? 'moderate'] * (condition === 'sleet' ? 0.7 : 1);
  if (condition === 'thunderstorm') mix.thunder = 0.7;
  if (condition === 'windy' || blow > 0.35) mix.wind = 0.25 + 0.5 * blow;
  // A still winter day has at least the air.
  if (place === 'nature' && season === 'winter' && !mix.wind) mix.wind = 0.15;
  if (heavy && mix.leaves) mix.leaves *= 0.6;
  return mix;
}

/** What is heard, the loudest first, for the line that says it in words. */
export function heard(mix: SoundMix): SoundKind[] {
  return soundKinds.filter((k) => mix[k]).sort((a, b) => mix[b]! - mix[a]!);
}
