import type { TransportConfig, TransportMode, TravelWay } from './modules/configs';
import { distanceMeters, type GeoPoint } from './schemas/geo';

/**
 * What a leg gives off, as an estimate per person (docs/plans/well-prepared.md,
 * section 2). The factors are the UK government's *Greenhouse gas reporting:
 * conversion factors 2026* (business travel, kg CO₂e per passenger-km), used
 * across Europe for company reports. Read from the revised flat file of July
 * 2026; Open Government Licence v3.0.
 */
export const FOOTPRINT_SOURCE = {
  year: 2026,
  url: 'https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026',
} as const;

/** Per passenger-km. A mode that is missing has no factor: its legs have no estimate. */
const PER_PASSENGER_KM: Partial<Record<TransportMode, number>> = {
  walk: 0,
  bike: 0,
  metro: 0.01549, // London Underground
  ferry: 0.01871, // foot passenger
  tram: 0.02121, // light rail and tram
  train: 0.03092, // national rail
  coach: 0.03948,
  bus: 0.10151, // average local bus
  taxi: 0.14861, // regular taxi
};
/** An average car, fuel unknown: per km driven, shared by the people in it. */
const CAR_PER_KM = 0.16591;
/** Average passenger, with the effects of flying high; an 8 % detour is in the factor already. */
const FLIGHT_PER_KM = [
  { upToKm: 700, factor: 0.22928 }, // domestic
  { upToKm: 3700, factor: 0.12786 }, // short-haul
  { upToKm: Infinity, factor: 0.15282 }, // long-haul
] as const;

/** People in a car when nobody has said, and in a shared ride before drivers have offered seats. */
export const CAR_PEOPLE = 2;
export const RIDE_PEOPLE = 3;
/** Roads, rails and sea lanes are longer than the straight line by about this much. */
const DETOUR = 1.2;

/** How far a leg is in metres: the way on the map when it is known, otherwise the straight line and a detour. */
export function legMeters(
  mode: TransportMode,
  from: GeoPoint,
  to: GeoPoint,
  route?: readonly (readonly [number, number])[] | null,
): number {
  const straight = distanceMeters(from, to);
  if (mode === 'flight') return straight;
  if (!route || route.length < 2) return straight * DETOUR;
  let length = 0;
  for (let i = 1; i < route.length; i++) {
    const [aLng, aLat] = route[i - 1]!;
    const [bLng, bLat] = route[i]!;
    length += distanceMeters({ lat: aLat, lng: aLng }, { lat: bLat, lng: bLng });
  }
  return length;
}

/** Kilograms of CO₂e for one person over this distance, or null when the mode has no factor. */
export function kgPerPerson(
  mode: TransportMode,
  meters: number,
  carPeople: number = CAR_PEOPLE,
): number | null {
  const km = meters / 1000;
  if (mode === 'flight') return km * FLIGHT_PER_KM.find((f) => km <= f.upToKm)!.factor;
  if (mode === 'car') return (km * CAR_PER_KM) / Math.max(1, carPeople);
  const factor = PER_PASSENGER_KM[mode];
  return factor === undefined ? null : km * factor;
}

/** What a way of travelling moves by: own tickets only when the organizer says what most take. */
export function wayMode(config: TransportConfig, way: TravelWay): TransportMode | null {
  if (way === 'group') return config.mode;
  return way === 'rideshare' ? 'car' : (config.travel.ownMode ?? null);
}

/** One person's estimate for a way before anyone has chosen. */
function wayKg(config: TransportConfig, way: TravelWay, from: GeoPoint, to: GeoPoint) {
  const mode = wayMode(config, way);
  if (!mode) return null;
  return kgPerPerson(
    mode,
    legMeters(mode, from, to),
    way === 'rideshare' ? RIDE_PEOPLE : CAR_PEOPLE,
  );
}

/**
 * The way of a leg that gives off least, for the leaf in the travel picker:
 * only when every way offered has an estimate and the next one gives off a
 * fifth more, so a leaf always means something.
 */
export function lightestWay(config: TransportConfig, ways: readonly TravelWay[]): TravelWay | null {
  const from = config.from?.geo;
  const to = config.to?.geo;
  if (!from || !to || ways.length < 2) return null;
  const all = ways.map((way) => ({ way, kg: wayKg(config, way, from, to) }));
  if (all.some((w) => w.kg === null)) return null;
  const [first, second] = all.sort((a, b) => a.kg! - b.kg!);
  return second!.kg! > 0 && first!.kg! <= second!.kg! * 0.8 ? first!.way : null;
}

export interface FootprintWay {
  way: TravelWay;
  mode: TransportMode | null;
  people: number;
  /** Shared rides: the cars that drive. */
  cars?: number;
  /** For everyone going this way, or null without an estimate. */
  kg: number | null;
}

/** What everyone going one way gives off together. */
export function wayTotal(
  config: TransportConfig,
  way: TravelWay,
  people: number,
  cars: number,
  route: readonly (readonly [number, number])[] | null,
): FootprintWay {
  const mode = wayMode(config, way);
  const from = config.from?.geo;
  const to = config.to?.geo;
  const row = { way, mode, people, ...(way === 'rideshare' ? { cars } : {}) };
  if (!mode || !from || !to) return { ...row, kg: null };
  const meters = legMeters(mode, from, to, mode === config.mode ? route : null);
  // Those still looking for a seat are counted as cars of three.
  const inCars = way === 'rideshare' ? people / Math.max(cars, 1) : CAR_PEOPLE;
  const each = kgPerPerson(mode, meters, inCars);
  return { ...row, kg: each === null ? null : each * people };
}

export interface FootprintLeg {
  activityId: string;
  meters: number | null;
  ways: FootprintWay[];
  /** Have not chosen yet; counted with the way they get if they do not. */
  undecided: number;
}

/** The trip's total over the legs that have an estimate, and how many people-legs have none. */
export function footprintTotal(legs: readonly Pick<FootprintLeg, 'ways'>[]) {
  let kg = 0;
  let without = 0;
  for (const leg of legs) {
    let missing = leg.ways.length === 0;
    for (const way of leg.ways) {
      if (way.kg === null) missing ||= way.people > 0;
      else kg += way.kg;
    }
    if (missing) without += 1;
  }
  return { kg, without };
}
