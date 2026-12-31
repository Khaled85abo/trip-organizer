import {
  isWet,
  utcToZonedDate,
  type CountryInfo,
  type TranslatableText,
  type TravelProfile,
  type WeatherCondition,
} from '@trip-organizer/shared';
import { activityArt, type ArtKind } from '@/components/art/kinds';
import type { TimelineActivity } from '@/lib/parse/timeline';

/**
 * The packing list that knows the trip (docs/plans/day-companions.md,
 * section 5): items worked out on the phone from the steps the member takes
 * part in, the weather at each, the facilities, the member's own needs and
 * the destination. Pure: the day's card (what to have ready tomorrow) and the
 * packing screen both read it. Nothing here leaves the phone.
 */
export const packingKeys = [
  'wetClothes',
  'changeOfClothes',
  'swimsuit',
  'flipFlops',
  'beachTowel',
  'sunCream',
  'sunHat',
  'waterBottle',
  'hikingBoots',
  'comfortableShoes',
  'skiClothes',
  'smartClothes',
  'passport',
  'tickets',
  'binoculars',
  'rainJacket',
  'warmLayers',
  'hatGloves',
  'adrenalinePens',
  'safeSnacks',
  'coolBag',
  'deviceCharger',
  'plugAdapter',
  'modestClothes',
  'powerBank',
  'organizerBring',
] as const;
export type PackingKey = (typeof packingKeys)[number];

export type PackingGroup = 'steps' | 'weather' | 'needs' | 'destination';

export interface PackingReason {
  kind: 'step' | 'weather' | 'facility' | 'need' | 'destination';
  activityId?: string;
}

export interface PackingItem {
  /** Stable across rebuilds, so a tick stays on its item. */
  id: string;
  key: PackingKey;
  group: PackingGroup;
  /** The organizer's own words (a ticketed step's *what to bring*). */
  text?: TranslatableText;
  values?: Record<string, string | number>;
  reasons: PackingReason[];
  /** Local days it is needed on, in order; empty for the whole trip. */
  days: string[];
}

/** The weather at a step, as the rules need it. */
export interface StepWeatherLite {
  tempC: number;
  condition: WeatherCondition;
  isDay: boolean;
}

export interface PackingInput {
  activities: TimelineActivity[];
  /** Steps the member takes part in (opt-in steps they have not joined are left out). */
  joined?: (activity: TimelineActivity) => boolean;
  weatherAt?: (activity: TimelineActivity) => StepWeatherLite | null;
  profile: Pick<TravelProfile, 'allergies' | 'intolerances' | 'dietType' | 'accessibility'> | null;
  country: CountryInfo | null;
  timeZone: string;
}

/** Steps that happen outside: the weather decides what to wear for them. */
export const outdoorArts: ReadonlySet<ArtKind> = new Set<ArtKind>([
  'hiking',
  'walk',
  'beach',
  'kayak',
  'sailboat',
  'ferry',
  'campfire',
  'aurora',
  'ski',
  'golf',
  'fishing',
  'sports',
  'birdwatching',
  'binoculars',
  'picnic',
  'grill',
  'zoo',
  'bike',
  'pin',
  'castle',
  'cableCar',
  'ferris',
  'cruise',
  'scooter',
  'balloon',
  'foodTruck',
  'crayfish',
  'berries',
  'festival',
  'landmark',
  'oldTown',
  'lighthouse',
  'ruins',
  'garden',
  'telescope',
  'viewpoint',
  'fireworks',
  'miniGolf',
  'treasure',
  'polaroids',
  'running',
  'sled',
  'husky',
  'surf',
  'raft',
  'horse',
  'zipline',
  'archery',
  'moose',
  'whale',
  'tent',
  'sunset',
  'farm',
  'sprout',
]);

const stepRules: Partial<Record<ArtKind, PackingKey[]>> = {
  kayak: ['wetClothes', 'changeOfClothes'],
  sailboat: ['wetClothes'],
  spa: ['swimsuit', 'flipFlops'],
  sauna: ['swimsuit', 'flipFlops'],
  beach: ['swimsuit', 'beachTowel', 'sunCream'],
  hiking: ['hikingBoots', 'waterBottle'],
  walk: ['comfortableShoes'],
  ski: ['skiClothes', 'hatGloves'],
  cloche: ['smartClothes'],
  party: ['smartClothes'],
  plane: ['passport'],
  birdwatching: ['binoculars'],
  moose: ['binoculars', 'warmLayers'],
  whale: ['binoculars', 'warmLayers'],
  swimming: ['swimsuit', 'beachTowel'],
  waterSlide: ['swimsuit', 'flipFlops', 'beachTowel'],
  hotTub: ['swimsuit', 'flipFlops'],
  penguin: ['swimsuit', 'beachTowel', 'warmLayers'],
  surf: ['swimsuit', 'beachTowel', 'sunCream'],
  snorkel: ['swimsuit', 'beachTowel', 'sunCream'],
  raft: ['wetClothes', 'changeOfClothes'],
  skate: ['hatGloves'],
  sled: ['hatGloves', 'changeOfClothes'],
  husky: ['hatGloves', 'warmLayers'],
  tent: ['warmLayers', 'waterBottle'],
  telescope: ['warmLayers'],
  berries: ['comfortableShoes', 'waterBottle'],
  oldTown: ['comfortableShoes'],
  landmark: ['comfortableShoes'],
  ruins: ['comfortableShoes', 'waterBottle'],
  horse: ['comfortableShoes'],
  zipline: ['comfortableShoes'],
};

const groupOf: Record<PackingKey, PackingGroup> = {
  wetClothes: 'steps',
  changeOfClothes: 'steps',
  swimsuit: 'steps',
  flipFlops: 'steps',
  beachTowel: 'steps',
  sunCream: 'weather',
  sunHat: 'weather',
  waterBottle: 'steps',
  hikingBoots: 'steps',
  comfortableShoes: 'steps',
  skiClothes: 'steps',
  smartClothes: 'steps',
  passport: 'steps',
  tickets: 'steps',
  binoculars: 'steps',
  rainJacket: 'weather',
  warmLayers: 'weather',
  hatGloves: 'weather',
  adrenalinePens: 'needs',
  safeSnacks: 'needs',
  coolBag: 'needs',
  deviceCharger: 'needs',
  plugAdapter: 'destination',
  modestClothes: 'destination',
  powerBank: 'destination',
  organizerBring: 'steps',
};

export function buildPackingList(input: PackingInput): PackingItem[] {
  const items = new Map<string, PackingItem>();
  const add = (
    id: string,
    key: PackingKey,
    reason: PackingReason,
    day: string | null,
    extra: Pick<PackingItem, 'text' | 'values'> = {},
  ) => {
    const item = items.get(id) ?? { id, key, group: groupOf[key], reasons: [], days: [], ...extra };
    if (!item.reasons.some((r) => r.kind === reason.kind && r.activityId === reason.activityId))
      item.reasons.push(reason);
    if (day && !item.days.includes(day)) item.days.push(day);
    items.set(id, item);
  };

  const steps = input.activities
    .filter((a) => a.status !== 'cancelled' && (input.joined?.(a) ?? true))
    .sort((a, b) => a.startAt.localeCompare(b.startAt));

  for (const activity of steps) {
    const day = utcToZonedDate(new Date(activity.startAt), input.timeZone);
    const art = activityArt(activity);
    const step = { kind: 'step' as const, activityId: activity.id };
    for (const key of stepRules[art] ?? []) add(key, key, step, day);
    if (activity.type === 'ticketed') {
      add('tickets', 'tickets', step, day);
      const bring = (activity.config.whatToBring as TranslatableText[] | undefined) ?? [];
      bring.forEach((text, n) =>
        add(`bring:${activity.id}:${n}`, 'organizerBring', step, day, { text }),
      );
    }

    const weather = input.weatherAt?.(activity) ?? null;
    if (weather && outdoorArts.has(art)) {
      const why = { kind: 'weather' as const, activityId: activity.id };
      if (isWet(weather.condition) && weather.condition !== 'snow')
        add('rainJacket', 'rainJacket', why, day);
      if (weather.tempC < 5 || weather.condition === 'snow')
        add('warmLayers', 'warmLayers', why, day);
      if (weather.tempC < -5) add('hatGloves', 'hatGloves', why, day);
      if (
        weather.tempC >= 25 &&
        weather.isDay &&
        (weather.condition === 'clear' || weather.condition === 'partly-cloudy')
      ) {
        add('sunCream', 'sunCream', why, day);
        add('sunHat', 'sunHat', why, day);
        add('waterBottle', 'waterBottle', why, day);
      }
    }

    for (const entry of activity.facilities?.items ?? []) {
      const why = { kind: 'facility' as const, activityId: activity.id };
      if (entry.kind === 'water' && entry.status === 'no')
        add('waterBottle', 'waterBottle', why, day);
      if (
        entry.kind === 'power' &&
        entry.status === 'no' &&
        input.profile?.accessibility?.medicalDevice
      )
        add('deviceCharger', 'deviceCharger', why, day);
    }
  }

  const profile = input.profile;
  if (profile) {
    const need = { kind: 'need' as const };
    if (profile.allergies.some((a) => a.adrenalinePen))
      add('adrenalinePens', 'adrenalinePens', need, null);
    if (profile.allergies.some((a) => a.severity === 'severe'))
      add('safeSnacks', 'safeSnacks', need, null);
    if (profile.accessibility?.coldMedication) add('coolBag', 'coolBag', need, null);
    if (profile.accessibility?.medicalDevice) add('deviceCharger', 'deviceCharger', need, null);
  }

  const place = { kind: 'destination' as const };
  if (input.country) {
    add('plugAdapter', 'plugAdapter', place, null, {
      values: { plugs: input.country.plugs.join(', '), volts: input.country.volts },
    });
    if (input.country.friday) add('modestClothes', 'modestClothes', place, null);
  }
  add('powerBank', 'powerBank', place, null);

  const order: PackingGroup[] = ['steps', 'weather', 'needs', 'destination'];
  return [...items.values()]
    .map((item) => ({ ...item, days: item.days.sort() }))
    .sort(
      (a, b) =>
        order.indexOf(a.group) - order.indexOf(b.group) ||
        (a.days[0] ?? '9999').localeCompare(b.days[0] ?? '9999'),
    );
}

/** The items a given day asks for (whole-trip items are not repeated each day). */
export function itemsForDay(items: PackingItem[], day: string): PackingItem[] {
  return items.filter((item) => item.days.includes(day));
}
