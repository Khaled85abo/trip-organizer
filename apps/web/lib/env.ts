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
  /** The map tile source, once open question Q7 (map tiles) is decided. Unset: no base map. */
  mapTilesUrl: process.env.NEXT_PUBLIC_MAP_TILES_URL ?? null,
};

/**
 * The pseudo-RTL locale ships in development and test builds. Production
 * builds include it only when explicitly enabled (E2E runs against one).
 */
export const pseudoLocalesEnabled =
  process.env.NEXT_PUBLIC_PSEUDO_LOCALES === 'on' ||
  (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_PSEUDO_LOCALES !== 'off');

export const isDev = process.env.NODE_ENV === 'development';
