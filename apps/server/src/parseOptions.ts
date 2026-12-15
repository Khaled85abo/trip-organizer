import { MongoClient } from 'mongodb';
import type { ServerConfig } from './config';
import type { Mailer } from './email/mailer';
import type { FileStore } from './files/store';
import { keycloakAuthAdapter } from './auth/keycloakAdapter';
import type { KeycloakVerifier } from './auth/keycloakVerifier';
import { registerCloud } from './cloud';
import type { ParseSdk } from './cloud/types';
import type { Logger } from './logger';
import {
  liveQueryClasses,
  readableClasses,
  schemaDefinitions,
  ttlIndexes,
  uniqueIndexes,
} from './schema';

export { readableClasses };

/**
 * REST routes a client may call (Parse `routeAllowList`). Everything else is
 * refused for non-master requests: password login, password reset, schemas,
 * installations, push, roles, config, batch, aggregate. Defence in depth on
 * top of CLPs and ACLs. Cloud Code and master-key calls are not affected.
 */
export const clientRoutes = [
  'health',
  'users',
  'users/me',
  'users/[A-Za-z0-9]+',
  'sessions/me',
  'logout',
  `classes/(${readableClasses.join('|')})`,
  `classes/(${readableClasses.join('|')})/[A-Za-z0-9]+`,
  'functions/[A-Za-z][A-Za-z0-9_]*',
];

/** One rate limit per Cloud function path (Parse matches paths with path-to-regexp, which has no alternation). */
function perFunction(names: string[], requestCount: number, errorResponseMessage: string) {
  return names.map((name) => ({
    requestPath: `/functions/${name}`,
    requestTimeWindow: 60_000,
    requestCount,
    errorResponseMessage,
  }));
}

async function ensureIndexes(databaseURI: string, logger: Logger) {
  const client = new MongoClient(databaseURI);
  try {
    await client.connect();
    const db = client.db();
    for (const index of uniqueIndexes) {
      await db.collection(index.collection).createIndex(index.keys, {
        name: index.name,
        unique: true,
        ...(index.partialOn
          ? { partialFilterExpression: { [index.partialOn]: { $exists: true } } }
          : {}),
      });
    }
    for (const index of ttlIndexes) {
      await db
        .collection(index.collection)
        .createIndex({ [index.field]: 1 }, { name: index.name, expireAfterSeconds: 0 });
    }
  } catch (err) {
    logger.error({ err }, 'Could not ensure unique indexes');
    throw err;
  } finally {
    await client.close();
  }
}

export interface ParseOptionsInput {
  config: ServerConfig;
  serverURL: string;
  verify: KeycloakVerifier;
  logger: Logger;
  mailer: Mailer;
  files: FileStore;
  fetch: typeof fetch;
  silent?: boolean;
  /** Receives the Parse instance Cloud Code runs on (tests use it for server-side helpers). */
  onCloud?: (Parse: ParseSdk) => void;
}

export async function buildParseOptions({
  config,
  serverURL,
  verify,
  logger,
  mailer,
  files,
  fetch,
  silent,
  onCloud,
}: ParseOptionsInput) {
  let filesAdapter: unknown;
  if (config.S3_ENDPOINT) {
    const { default: S3Adapter } = await import('@parse/s3-files-adapter');
    filesAdapter = new S3Adapter({
      bucket: config.S3_BUCKET,
      region: config.S3_REGION,
      directAccess: false,
      presignedUrl: true,
      presignedUrlExpires: 900,
      s3overrides: {
        endpoint: config.S3_ENDPOINT,
        forcePathStyle: true,
        region: config.S3_REGION,
        credentials: {
          accessKeyId: config.S3_ACCESS_KEY ?? '',
          secretAccessKey: config.S3_SECRET_KEY ?? '',
        },
      },
    });
  }

  return {
    appId: config.PARSE_APP_ID,
    masterKey: config.PARSE_MASTER_KEY,
    serverURL,
    publicServerURL: config.PARSE_PUBLIC_SERVER_URL ?? serverURL,
    databaseURI: config.DATABASE_URI,
    cloud: (Parse: ParseSdk) => {
      onCloud?.(Parse);
      registerCloud(Parse, { verify, logger, mailer, config, files, fetch });
    },
    auth: { keycloak: { module: keycloakAuthAdapter(verify) } },
    enableAnonymousUsers: false,
    allowClientClassCreation: false,
    enforcePrivateUsers: true,
    sessionLength: config.SESSION_LENGTH_SECONDS,
    extendSessionOnUse: true,
    expireInactiveSessions: true,
    allowOrigin: config.CORS_ORIGINS,
    routeAllowList: clientRoutes,
    rateLimit: [
      {
        requestPath: '/users',
        requestMethods: ['POST'],
        requestTimeWindow: 60_000,
        requestCount: 30,
        errorResponseMessage: 'Too many sign-in attempts. Try again in a minute.',
      },
      // Per address, the functions themselves bound guessing (docs/08-privacy-and-security.md);
      // these bound one network. Generous: a whole office may sign in behind one address.
      ...perFunction(['requestSignInCode'], 20, 'Too many codes requested. Try again in a minute.'),
      ...perFunction(['signInWithCode'], 60, 'Too many attempts. Try again in a minute.'),
      {
        requestPath: '/functions/createTrip',
        requestTimeWindow: 60_000,
        requestCount: 20,
        errorResponseMessage: 'Too many new trips at once. Try again in a minute.',
      },
      ...perFunction(
        ['inviteMembers', 'resendInvitation'],
        20,
        'Too many invitations at once. Try again in a minute.',
      ),
      ...perFunction(
        ['getInvitationPreview', 'acceptInvitation'],
        60,
        'Too many attempts. Try again in a minute.',
      ),
      // Partner pages poll once a minute; this bounds guessing and scraping per address.
      ...perFunction(
        ['partnerView', 'partnerAction'],
        120,
        'Too many requests. Try again in a minute.',
      ),
      // A shared location updates at most every 15 s (the function skips faster ones).
      ...perFunction(['updateHelpLocation'], 20, 'Too many location updates.'),
      ...perFunction(['askForHelp'], 10, 'Too many requests. Try again in a minute.'),
      ...perFunction(['searchPlaces'], 30, 'Too many searches. Try again in a minute.'),
      ...perFunction(
        ['tripRoutes', 'tripWeather'],
        60,
        'Too many requests. Try again in a minute.',
      ),
      ...perFunction(
        ['nudge', 'createPartnerLink', 'regeneratePartnerLink'],
        30,
        'Too many requests. Try again in a minute.',
      ),
    ],
    schema: {
      definitions: schemaDefinitions,
      lockSchemas: true,
      strict: true,
      recreateModifiedFields: false,
      deleteExtraFields: false,
      afterMigration: () => ensureIndexes(config.DATABASE_URI, logger),
    },
    // With several server replicas, LiveQuery events travel through Redis.
    liveQuery: {
      classNames: liveQueryClasses,
      ...(config.LIVEQUERY_REDIS_URL ? { redisURL: config.LIVEQUERY_REDIS_URL } : {}),
    },
    ...(filesAdapter ? { filesAdapter } : {}),
    // Uploads open with their own type and size rules in Phase 2 (cover photos).
    fileUpload: {
      enableForPublic: false,
      enableForAnonymousUser: false,
      enableForAuthenticatedUser: false,
      allowedFileUrlDomains: [],
    },
    maxLimit: 1000,
    // Defaults Parse 9 announces it will change, set explicitly. Each takes the
    // safer future value, except that users keep seeing their own email.
    readOnlyMasterKeyIps: ['127.0.0.1', '::1'],
    allowAggregationForReadOnlyMasterKey: false,
    protectedFieldsOwnerExempt: true,
    protectedFieldsTriggerExempt: true,
    protectedFieldsSaveResponseExempt: false,
    enableLiveQueryClassLevelPermissionRoles: true,
    installation: { duplicateDeviceTokenActionEnforceAuth: true },
    pages: { encodePageParamHeaders: true },
    requestComplexity: {
      includeDepth: 10,
      includeCount: 100,
      subqueryDepth: 10,
      queryDepth: 10,
      graphQLDepth: 20,
      graphQLFields: 200,
      batchRequestLimit: 100,
    },
    security: {
      enableCheck: config.NODE_ENV !== 'production',
      enableCheckLog: config.NODE_ENV === 'development',
    },
    silent: silent ?? config.NODE_ENV === 'test',
    logLevel: config.NODE_ENV === 'test' ? 'error' : 'warn',
    ...(config.MASTER_KEY_IPS?.length ? { masterKeyIps: config.MASTER_KEY_IPS } : {}),
    // In production, no log files: they would hold request inputs (PROGRESS.md, Phase 2
    // findings) and need a writable folder. pino writes structured logs to stdout instead.
    ...(config.NODE_ENV === 'production' ? { logsFolder: null } : {}),
    verifyServerUrl: false,
  };
}
