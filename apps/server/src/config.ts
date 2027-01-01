import { createECDH } from 'node:crypto';
import { z } from 'zod';

/**
 * Server configuration from environment variables. Development has working
 * defaults so `docker compose up && npm run dev` runs without a `.env`;
 * production refuses to start with any development default.
 */
const DEV_MASTER_KEY = 'dev-master-key-not-for-production';
const DEV_VAPID_SUBJECT = 'mailto:no-reply@trip-organizer.test';

const list = z.string().transform((s) =>
  s
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean),
);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(1337),
  PARSE_APP_ID: z.string().default('trip-organizer'),
  PARSE_MASTER_KEY: z.string().min(16).default(DEV_MASTER_KEY),
  PARSE_SERVER_URL: z.url().default('http://localhost:1337/parse'),
  PARSE_PUBLIC_SERVER_URL: z.url().optional(),
  DATABASE_URI: z
    .string()
    .default('mongodb://localhost:27017/trip-organizer?replicaSet=rs0&directConnection=true'),
  KEYCLOAK_ISSUER: z.url().default('http://localhost:8080/realms/trip-organizer'),
  KEYCLOAK_CLIENT_ID: z.string().default('trip-organizer-web'),
  /**
   * Sign-in with Keycloak tokens (`authData.keycloak`), as the web app's
   * `AUTH_KEYCLOAK` (docs/plans/security-review.md, S16). Unset: on in
   * development (the seed signs its users in through Keycloak), off otherwise.
   */
  AUTH_KEYCLOAK: z.enum(['on', 'off']).optional(),
  /** Origins allowed to call the API from a browser: the web app, and the dashboard in development. */
  CORS_ORIGINS: list.default(['http://localhost:3000', 'http://localhost:4040']),
  SESSION_LENGTH_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(24 * 60 * 60),
  /**
   * The longest a session lasts, however often it is used (it is extended on
   * every use otherwise). The worker ends older ones; signing in again takes an
   * email code (docs/plans/security-review-2.md, S38).
   */
  SESSION_MAX_DAYS: z.coerce.number().int().positive().default(30),
  S3_ENDPOINT: z.url().optional(),
  S3_BUCKET: z.string().default('trip-organizer'),
  S3_REGION: z.string().default('eu-north-1'),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  /** The S3 endpoint as browsers reach it, for presigned URLs, when it differs from S3_ENDPOINT. */
  S3_PUBLIC_ENDPOINT: z.url().optional(),
  /**
   * Signs the short-lived file URLs the server serves itself (files kept in
   * MongoDB GridFS when S3_ENDPOINT is unset). Derived from the master key if unset.
   */
  FILES_SIGNING_SECRET: z.string().min(32).optional(),
  /**
   * Videos (docs/06-architecture.md#files): the largest upload in megabytes and
   * the longest clip in minutes. ffmpeg and ffprobe strip metadata, take the
   * poster frame and convert for playback; videos are refused without them.
   */
  VIDEO_MAX_MB: z.coerce.number().int().positive().default(2048),
  VIDEO_MAX_MINUTES: z.coerce.number().positive().default(30),
  FFMPEG_PATH: z.string().default('ffmpeg'),
  FFPROBE_PATH: z.string().default('ffprobe'),
  /** Where uploads are spooled while they are checked (the OS temp folder when unset). */
  UPLOAD_TMP_DIR: z.string().optional(),
  /**
   * Megabytes of that folder video uploads may use at once. A video needs twice
   * its size while its metadata is stripped; an upload that would go over waits
   * its turn (refused with RATE_LIMITED), so the folder never fills and the pod
   * is never evicted (docs/plans/security-review-2.md, S26). Keep it below the
   * folder's real size (the chart's `server.tmpSize`).
   */
  UPLOAD_TMP_BUDGET_MB: z.coerce.number().int().positive().default(3584),
  /**
   * Megabytes one person may upload in 24 hours, across trips: the per-minute
   * limits allowed terabytes a day (docs/plans/security-review-2.md, S50).
   */
  UPLOAD_DAILY_MB: z.coerce.number().int().positive().default(20_480),
  /**
   * Development only: host names besides localhost and IP addresses the server
   * answers to (a tunnel's name, comma-separated). Any other name is refused, so
   * a web page cannot rebind its own name to this machine and use the dev
   * master key or devSignIn (docs/plans/security-review-2.md, S57).
   */
  DEV_ALLOWED_HOSTS: z
    .string()
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map((h) => h.trim().toLowerCase())
            .filter(Boolean)
        : [],
    ),
  /** Which worker jobs this worker runs: all, core (reminders, deadlines, purges) or media (video, integrity). */
  WORKER_JOBS: z.enum(['all', 'core', 'media']).default('all'),
  /**
   * Addresses that may use the master key (Parse's masterKeyIps; IPs or CIDR
   * ranges). Unset: this machine only. In Kubernetes the worker calls the server
   * from another pod: the chart sets the cluster's private ranges.
   */
  MASTER_KEY_IPS: list.optional(),
  /**
   * Redis for LiveQuery and the rate limits when more than one server replica
   * runs (Kubernetes). Unset: in process.
   */
  LIVEQUERY_REDIS_URL: z.string().optional(),
  /**
   * The proxies in front of the server whose `X-Forwarded-For` is believed:
   * Express's `trust proxy` (a hop count, or addresses, CIDR ranges and
   * `loopback` / `uniquelocal`, comma-separated). Rate limits, audit IP hashes
   * and the master key's address check all need the visitor's address, not
   * the ingress's (docs/plans/security-review.md, S3). Unset: none, as when
   * the server is reached directly. The chart trusts the cluster's private ranges.
   */
  TRUST_PROXY: z
    .string()
    .optional()
    .transform((v) => {
      const value = v?.trim();
      if (!value || value === 'false') return false as const;
      if (/^\d+$/.test(value)) return Number(value);
      return value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }),
  /**
   * Sign-in codes one address can receive per hour and per day. Unset: 5 and
   * 10, except in development, where end-to-end runs and the seed sign the
   * same test users in again and again (100 and 1000).
   */
  SIGN_IN_CODES_PER_HOUR: z.coerce.number().int().positive().optional(),
  /**
   * Sign-in codes the whole installation sends in an hour: the per-address
   * limits did not stop codes being mailed to any number of addresses, which
   * spends the mail domain's reputation (docs/plans/security-review-2.md, S39).
   * Unset: 1000 (100 000 in development).
   */
  SIGN_IN_CODES_TOTAL_PER_HOUR: z.coerce.number().int().positive().optional(),
  SIGN_IN_CODES_PER_DAY: z.coerce.number().int().positive().optional(),
  /**
   * Development sign-in: any address, no emailed code, from this machine only
   * (docs/06-architecture.md#development-sign-in). Unset: on in development,
   * off otherwise. Production refuses to start with it on.
   */
  DEV_SIGN_IN: z.enum(['on', 'off']).optional(),
  /**
   * Place search (geocoding): a Photon API endpoint (`…/api`). Unset: place
   * search is off, except in development, which uses the public Photon
   * instance. Production should run its own (open question Q7).
   */
  GEOCODER_URL: z.url().optional(),
  /**
   * Routes for the trip map: an OSRM endpoint, with `{profile}` (foot, car)
   * and `{coordinates}` in it. Unset: off (the map draws curves), except in
   * development, which uses the public FOSSGIS servers.
   */
  ROUTER_URL: z.string().optional(),
  /**
   * The map's vector tiles (a TileJSON URL, OpenMapTiles schema), which the
   * server reads to follow ferry lines. Unset: off, except in development (OpenFreeMap).
   */
  MAP_TILES_URL: z.url().optional(),
  /**
   * Weather (docs/plans/weather-scenes.md#4-data): Open-Meteo's forecast
   * endpoint (`…/v1/forecast`). Unset: weather is off, except in development,
   * which uses the public endpoints. Only rounded places and dates are sent.
   */
  WEATHER_URL: z.url().optional(),
  /** Open-Meteo's archive (`…/v1/archive`): days gone by and typical weather beyond the forecast. */
  WEATHER_ARCHIVE_URL: z.url().optional(),
  /** Open-Meteo's commercial hosts take an API key; the free ones are for non-commercial use. */
  WEATHER_API_KEY: z.string().optional(),
  /**
   * Public holidays for the plan checker (docs/plans/day-companions.md, section 7):
   * Nager.Date's API (`…/api/v3`). Unset: no holiday checks, except in
   * development, which uses the public one. Only a country and a year are sent.
   */
  HOLIDAYS_URL: z.url().optional(),
  /**
   * Exchange rates for *Good to know* (docs/plans/well-prepared.md, section 3):
   * the European Central Bank's daily XML, or a copy in the same form. Unset:
   * members type a rate themselves, except in development, which uses the
   * public one. Nothing is sent.
   */
  RATES_URL: z.url().optional(),
  /**
   * Northern lights tonight (docs/plans/close-at-hand.md, section 7): the
   * forecast of the planetary K index by NOAA's Space Weather Prediction
   * Center, or a copy in the same form. Unset: nothing is said about them,
   * except in development, which uses the public one. Nothing is sent.
   */
  AURORA_URL: z.url().optional(),
  /**
   * Stories of places (docs/plans/shared-moments.md, section 2): the server
   * asks Wikipedia, Wikidata and Wikimedia Commons when an organizer picks
   * one. Only a step's position and an article's name are sent. Unset: on in
   * development, off otherwise; the organizers' own words always work.
   */
  PLACE_STORIES: z.enum(['on', 'off']).optional(),
  /**
   * A web address or email of whoever runs this installation. Wikimedia asks
   * its clients for one and otherwise answers only 10 requests a minute, less
   * than one story takes: production needs it to turn stories on.
   */
  PLACE_STORIES_CONTACT: z
    .string()
    .regex(/^[\x21-\x7e]{3,200}$/, 'a web address or an email address')
    .optional(),
  /**
   * Web Push (VAPID, docs/plans/web-push.md). Without keys, development and
   * tests make a pair once and keep it in MongoDB (`ServerKey`); production
   * without keys sends no push. Production needs a real `mailto:` or `https:`
   * contact for the push services (Apple refuses others).
   */
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z
    .string()
    .regex(/^(mailto:|https:\/\/)/, 'A mailto: or https: address')
    .default(DEV_VAPID_SUBJECT),
  /**
   * Push services a phone's address may point at, besides the browsers' own
   * (Google, Mozilla, Apple, Microsoft): host names, or `.example.com` for a
   * domain and its subdomains, comma-separated. The server calls no other host.
   */
  PUSH_HOSTS: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ),
  /**
   * Who sends notifications' emails and pushes (docs/plans/web-push.md, D14):
   * `worker` (the background worker, every 2 seconds; requests answer at once)
   * or `inline` (the request itself, through the same queue: tests and a
   * single-process setup without the worker).
   */
  NOTIFY_DELIVERY: z.enum(['worker', 'inline']).default('worker'),
  /** A folder of PMTiles map extracts the server serves at /tiles (development; production uses object storage or a CDN). */
  MAP_TILES_DIR: z.string().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /**
   * Administrators, by email address. They decide who may start trips: only
   * the organizers they list, and they themselves (docs/plans/security-review.md,
   * S11). Production refuses to start without one. Unset in development: anyone
   * may start a trip, as before.
   */
  ADMIN_EMAILS: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ),
  /** The web app's public address, for links in emails. */
  WEB_URL: z.url().default('http://localhost:3000'),
  /** Outgoing mail. Mailpit catches everything in development. */
  SMTP_URL: z.string().default('smtp://localhost:1025'),
  MAIL_FROM: z.string().default('"Trip Organizer" <no-reply@trip-organizer.test>'),
});

export type ServerConfig = z.infer<typeof envSchema>;

/** Whether Keycloak tokens sign anyone in: asked for, or development with nothing said. */
export function keycloakEnabled(config: Pick<ServerConfig, 'NODE_ENV' | 'AUTH_KEYCLOAK'>): boolean {
  return (
    config.AUTH_KEYCLOAK === 'on' || (!config.AUTH_KEYCLOAK && config.NODE_ENV === 'development')
  );
}

/** Whether anyone may start a trip: development without administrators only. */
export function tripStartsOpen(config: Pick<ServerConfig, 'NODE_ENV' | 'ADMIN_EMAILS'>): boolean {
  return config.NODE_ENV === 'development' && !config.ADMIN_EMAILS.length;
}

/** Whether `devSignIn` exists: asked for, or development with nothing said. */
export function devSignInEnabled(config: Pick<ServerConfig, 'NODE_ENV' | 'DEV_SIGN_IN'>): boolean {
  if (config.NODE_ENV === 'production') return false;
  return config.DEV_SIGN_IN === 'on' || (!config.DEV_SIGN_IN && config.NODE_ENV === 'development');
}

/**
 * A VAPID pair as `web-push generate-vapid-keys` prints it: unpadded base64url,
 * a 65-byte public key that belongs to the 32-byte private one. A stray newline
 * or `=` would otherwise make every send fail (docs/plans/web-push.md).
 */
function assertVapidPair(publicKey: string, privateKey: string) {
  const bytes = (value: string) =>
    /^[A-Za-z0-9_-]+$/.test(value) ? Buffer.from(value, 'base64url') : Buffer.alloc(0);
  const pub = bytes(publicKey);
  const priv = bytes(privateKey);
  if (pub.length !== 65 || priv.length !== 32)
    throw new Error('VAPID keys must be unpadded base64url: 65 bytes public, 32 bytes private.');
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(priv);
  if (!ecdh.getPublicKey().equals(pub))
    throw new Error('VAPID_PUBLIC_KEY does not belong to VAPID_PRIVATE_KEY.');
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const config = envSchema.parse(env);
  if (config.NODE_ENV === 'production' && config.PARSE_MASTER_KEY === DEV_MASTER_KEY) {
    throw new Error('PARSE_MASTER_KEY must be set in production.');
  }
  if (config.NODE_ENV === 'production' && new URL(config.WEB_URL).hostname === 'localhost') {
    throw new Error('WEB_URL must be set in production.');
  }
  if (config.NODE_ENV === 'production' && config.DEV_SIGN_IN === 'on') {
    throw new Error('DEV_SIGN_IN signs anyone in without a code: never in production.');
  }
  if (config.NODE_ENV === 'production' && !config.ADMIN_EMAILS.length) {
    throw new Error('ADMIN_EMAILS must name at least one administrator in production.');
  }
  if (Boolean(config.VAPID_PUBLIC_KEY) !== Boolean(config.VAPID_PRIVATE_KEY)) {
    throw new Error('VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY go together.');
  }
  if (config.VAPID_PUBLIC_KEY && config.VAPID_PRIVATE_KEY)
    assertVapidPair(config.VAPID_PUBLIC_KEY, config.VAPID_PRIVATE_KEY);
  if (
    config.NODE_ENV === 'production' &&
    config.VAPID_PUBLIC_KEY &&
    config.VAPID_SUBJECT === DEV_VAPID_SUBJECT
  ) {
    throw new Error('VAPID_SUBJECT must be a real contact address in production.');
  }
  if (
    config.NODE_ENV === 'production' &&
    config.PLACE_STORIES === 'on' &&
    !config.PLACE_STORIES_CONTACT
  ) {
    throw new Error('PLACE_STORIES=on needs PLACE_STORIES_CONTACT: Wikimedia asks who calls it.');
  }
  if (config.NODE_ENV === 'development') {
    config.GEOCODER_URL ??= 'https://photon.komoot.io/api';
    config.ROUTER_URL ??=
      'https://routing.openstreetmap.de/routed-{profile}/route/v1/driving/{coordinates}';
    config.MAP_TILES_URL ??= 'https://tiles.openfreemap.org/planet';
    config.WEATHER_URL ??= 'https://api.open-meteo.com/v1/forecast';
    config.WEATHER_ARCHIVE_URL ??= 'https://archive-api.open-meteo.com/v1/archive';
    config.HOLIDAYS_URL ??= 'https://date.nager.at/api/v3';
    config.RATES_URL ??= 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
    config.AURORA_URL ??=
      'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json';
    config.PLACE_STORIES ??= 'on';
  }
  return config;
}
