/**
 * Public configuration, inlined into the browser bundle. Defaults match the
 * local stack in infra/docker-compose.yml.
 */
export const publicEnv = {
  parseServerUrl: process.env.NEXT_PUBLIC_PARSE_SERVER_URL ?? 'http://localhost:1337/parse',
  parseLiveQueryUrl: process.env.NEXT_PUBLIC_PARSE_LIVEQUERY_URL ?? 'ws://localhost:1337/parse',
  parseAppId: process.env.NEXT_PUBLIC_PARSE_APP_ID ?? 'trip-organizer',
  keycloakIssuer:
    process.env.NEXT_PUBLIC_KEYCLOAK_ISSUER ?? 'http://localhost:8080/realms/trip-organizer',
  /** Origin of presigned file URLs when files live in S3. Unset: Parse's origin serves them. */
  filesOrigin: process.env.NEXT_PUBLIC_FILES_ORIGIN ?? null,
  /**
   * The trip map's base map: vector tiles in the OpenMapTiles schema, as a
   * TileJSON URL, drawn in the app's own style (components/map/mapStyle.ts).
   * Unset: OpenFreeMap (OpenStreetMap data, no key), a provisional answer to
   * Q7; `off` draws the stops on plain land colour.
   */
  mapTilesUrl:
    process.env.NEXT_PUBLIC_MAP_TILES_URL === 'off'
      ? null
      : (process.env.NEXT_PUBLIC_MAP_TILES_URL ?? 'https://tiles.openfreemap.org/planet'),
  /** The build, from next.config.ts: what the phone keeps offline belongs to one build. */
  buildStamp: process.env.BUILD_STAMP ?? 'dev',
  /** Fonts for the map's labels (MapLibre glyphs). */
  mapGlyphsUrl:
    process.env.NEXT_PUBLIC_MAP_GLYPHS_URL ??
    'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
};

/**
 * The pseudo-RTL locale ships in development and test builds. Production
 * builds include it only when explicitly enabled (E2E runs against one).
 */
export const pseudoLocalesEnabled =
  process.env.NEXT_PUBLIC_PSEUDO_LOCALES === 'on' ||
  (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_PSEUDO_LOCALES !== 'off');

export const isDev = process.env.NODE_ENV === 'development';
