import { objectIdSchema } from '@trip-organizer/shared';
import { z } from 'zod';
import { organizerAccess, requireUser } from '../context';
import { invalid, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Place search for the organizer's map picker
 * (docs/06-architecture.md#maps-places--weather). The server asks the
 * geocoder, so members' and organizers' browsers never talk to it, and only
 * the query text leaves the installation. Answers are trimmed to what the
 * picker shows.
 */
const searchPlacesInputSchema = z.strictObject({
  tripId: objectIdSchema,
  query: z.string().trim().min(2).max(120),
  /** Prefer places near here: the trip's destination or the map's centre. */
  near: z
    .strictObject({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
    .optional(),
  locale: z.string().max(10).optional(),
});

/** One feature of a Photon (GeoJSON) answer. */
const photonFeatureSchema = z.object({
  geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
  properties: z
    .object({
      name: z.string().optional(),
      street: z.string().optional(),
      housenumber: z.string().optional(),
      postcode: z.string().optional(),
      city: z.string().optional(),
      country: z.string().optional(),
    })
    .partial(),
});

export interface PlaceResult {
  name: string;
  address?: string;
  geo: { lat: number; lng: number };
}

export function placeFromPhoton(feature: z.infer<typeof photonFeatureSchema>): PlaceResult | null {
  const [lng, lat] = feature.geometry.coordinates;
  const p = feature.properties;
  const street = [p.street, p.housenumber].filter(Boolean).join(' ');
  const town = [p.postcode, p.city].filter(Boolean).join(' ');
  const name = p.name ?? street;
  if (!name || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const address = [street !== name ? street : '', town, p.country].filter(Boolean).join(', ');
  return {
    name: name.slice(0, 120),
    ...(address ? { address: address.slice(0, 200) } : {}),
    geo: { lat, lng },
  };
}

/** Photon translates names into these; other languages get the local names. */
const photonLanguages = new Set(['en', 'de', 'fr']);

export function registerPlaces(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('searchPlaces', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(searchPlacesInputSchema, request.params);
    await organizerAccess(Parse, input.tripId, user);
    const endpoint = deps.config.GEOCODER_URL;
    if (!endpoint) return { available: false, places: [] };

    const url = new URL(endpoint);
    url.searchParams.set('q', input.query);
    url.searchParams.set('limit', '6');
    if (input.near) {
      url.searchParams.set('lat', input.near.lat.toFixed(4));
      url.searchParams.set('lon', input.near.lng.toFixed(4));
    }
    const lang = input.locale?.slice(0, 2);
    if (lang && photonLanguages.has(lang)) url.searchParams.set('lang', lang);

    let body: unknown;
    try {
      const res = await deps.fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'trip-organizer/1 (place search)' },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw new Error(`Geocoder answered ${res.status}`);
      body = await res.json();
    } catch (err) {
      deps.logger.warn({ err: (err as Error).message }, 'Place search failed');
      throw invalid('Place search is not answering. Try again, or tap the map.');
    }
    const features = z.object({ features: z.array(z.unknown()) }).safeParse(body);
    const places = (features.success ? features.data.features : [])
      .map((f) => photonFeatureSchema.safeParse(f))
      .flatMap((f) => (f.success ? [placeFromPhoton(f.data)] : []))
      .filter((p): p is PlaceResult => p !== null);
    return { available: true, places };
  });
}
