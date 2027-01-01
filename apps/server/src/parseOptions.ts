import { storageOnlyFields } from '@trip-organizer/shared';
import { MongoClient, type Db } from 'mongodb';
import { keycloakEnabled, type ServerConfig } from './config';
import type { Mailer } from './email/mailer';
import type { FileStore } from './files/store';
import { PARSE_BODY_LIMIT_BYTES } from './http/parseGuards';
import { disabledKeycloakAdapter, keycloakAuthAdapter } from './auth/keycloakAdapter';
import type { KeycloakVerifier } from './auth/keycloakVerifier';
import { registerCloud } from './cloud';
import type { ParseSdk } from './cloud/types';
import type { Logger } from './logger';
import { fileInfoFields } from './schema/files';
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

/**
 * One rate limit per Cloud function path (Parse matches paths with
 * path-to-regexp, which has no alternation). `ip` counts per visitor address,
 * which behind an ingress needs `TRUST_PROXY`; `user` counts per signed-in
 * account, so colleagues behind one office address keep their own budget.
 */
function perFunction(
  names: string[],
  requestCount: number,
  errorResponseMessage: string,
  zone: 'ip' | 'user' = 'ip',
) {
  return names.map((name) => ({
    requestPath: `/functions/${name}`,
    requestTimeWindow: 60_000,
    requestCount,
    errorResponseMessage,
    zone,
  }));
}

function rateLimits() {
  return [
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
    ...perFunction(['getInvitationPreview'], 60, 'Too many attempts. Try again in a minute.'),
    // Partner pages poll once a minute; this bounds guessing and scraping per address.
    ...perFunction(
      ['partnerView', 'partnerAction'],
      120,
      'Too many requests. Try again in a minute.',
    ),
    // Signed in: per account.
    ...perFunction(
      ['createTrip'],
      20,
      'Too many new trips at once. Try again in a minute.',
      'user',
    ),
    ...perFunction(
      ['inviteMembers', 'resendInvitation'],
      20,
      'Too many invitations at once. Try again in a minute.',
      'user',
    ),
    ...perFunction(['acceptInvitation'], 60, 'Too many attempts. Try again in a minute.', 'user'),
    // A shared location updates at most every 15 s (the function skips faster ones).
    ...perFunction(['updateHelpLocation'], 20, 'Too many location updates.', 'user'),
    // Starting or changing a share tells the people chosen (docs/plans/web-push.md, 3.6):
    // nobody can loop it to make someone's phone ring.
    ...perFunction(
      ['shareLocation', 'updateLocationShare', 'endLocationShare'],
      10,
      'Too many changes to your shared location. Try again in a minute.',
      'user',
    ),
    ...perFunction(['askForHelp'], 10, 'Too many requests. Try again in a minute.', 'user'),
    ...perFunction(['searchPlaces'], 30, 'Too many searches. Try again in a minute.', 'user'),
    ...perFunction(
      ['tripRoutes', 'tripWeather'],
      60,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    // Chat: generous for a lively group, tight enough to stop a flood.
    ...perFunction(['sendChatMessage'], 30, 'Too many messages. Wait a moment.', 'user'),
    ...perFunction(
      ['editChatMessage', 'deleteChatMessage', 'pinChatMessage'],
      30,
      'Too many changes. Try again in a minute.',
      'user',
    ),
    ...perFunction(
      ['reactToChatMessage', 'markChatRead'],
      60,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    ...perFunction(['chatInbox'], 120, 'Too many requests. Try again in a minute.', 'user'),
    ...perFunction(
      ['nudge', 'createPartnerLink', 'regeneratePartnerLink'],
      30,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    // The day's companions (docs/plans/day-companions.md). A postcard can send
    // an email to any address; a safety check emails every member.
    ...perFunction(['createPostcard'], 5, 'Too many postcards at once. Wait a moment.', 'user'),
    // Phone notifications (docs/plans/web-push.md): saved each time the app opens;
    // a test message on request only.
    ...perFunction(
      ['pushConfig', 'savePushSubscription', 'deletePushSubscription'],
      30,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    ...perFunction(['testPush'], 5, 'Too many test messages. Wait a moment.', 'user'),
    ...perFunction(
      ['startSafetyCheck', 'closeSafetyCheck'],
      6,
      'Too many safety checks at once. Wait a moment.',
      'user',
    ),
    ...perFunction(
      ['stampPassport', 'checkMeal', 'claimPackingItem', 'savePackingItem'],
      60,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    // The quiet helpers (docs/plans/quiet-helpers.md). Asking tells every member.
    ...perFunction(['askMood'], 6, 'Too many requests. Try again in a minute.', 'user'),
    ...perFunction(
      [
        'skipStep',
        'answerMood',
        'sittingOut',
        'moodReport',
        'saveTripQuestion',
        'deleteTripQuestion',
        'tripDoors',
        'saveTripDoor',
      ],
      60,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    // The shared moments (docs/plans/shared-moments.md). A story asks Wikipedia.
    ...perFunction(
      ['placeStoryOptions', 'savePlaceStory', 'deletePlaceStory'],
      20,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    ...perFunction(
      ['addMapPin', 'deleteMapPin', 'keepMeal'],
      30,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    ...perFunction(
      ['createBigScreen', 'connectBigScreen', 'updateBigScreen', 'deleteBigScreen'],
      30,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    // Phones in sync: each asks a few times to measure how far off its clock is.
    ...perFunction(['syncMoment'], 120, 'Too many requests. Try again in a minute.', 'user'),
    ...perFunction(
      ['startSyncMoment', 'stopSyncMoment'],
      12,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    ...perFunction(
      ['saveCapsuleNote', 'deleteCapsuleNote'],
      20,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    // The screens themselves, without an account: a hotel's may share one address.
    ...perFunction(['openBigScreen'], 20, 'Too many requests. Try again in a minute.'),
    ...perFunction(
      ['bigScreenView', 'bigScreenScene'],
      300,
      'Too many requests. Try again in a minute.',
    ),
    ...perFunction(
      ['askVenues', 'addVenues', 'venueLink'],
      10,
      'Too many requests to venues. Try again in a minute.',
      'user',
    ),
    // The venue's page, without an account.
    ...perFunction(['venueView', 'answerVenue'], 60, 'Too many requests. Try again in a minute.'),
    // The trip book: hearts are quick, lines are few.
    ...perFunction(
      ['heartPhoto', 'keepPhotoOut', 'leaveOutOfBook'],
      120,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    ...perFunction(
      ['saveDayLine', 'deleteDayLine'],
      20,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    // The northern lights: one answer for everyone, asked a few times an evening.
    ...perFunction(['auroraForecast'], 20, 'Too many requests. Try again in a minute.', 'user'),
    // What earlier trips remember (docs/plans/close-at-hand.md, section 6).
    ...perFunction(
      ['partnersFromBefore', 'menusFromBefore', 'notesFromBefore', 'saveStepNote'],
      30,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    // The soundtrack: hearts are quick, songs are few.
    ...perFunction(['heartSong'], 120, 'Too many requests. Try again in a minute.', 'user'),
    // Wish cards: swiped quickly, eight at a time.
    ...perFunction(
      ['saveWish', 'tripWishes'],
      120,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    ...perFunction(
      ['addSong', 'removeSong', 'savePlaylist'],
      20,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    ...perFunction(
      ['saveReceipt', 'deleteReceipt', 'decideReceipts', 'saveReceiptRules', 'receiptsFileLink'],
      30,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    // People at home: the member's own page, and the one they open without an account.
    ...perFunction(
      [
        'myHome',
        'showHomeLeg',
        'reportHomeLeg',
        'saveHomeLink',
        'renewHomeLink',
        'deleteHomeLink',
        'saveOwnJourney',
        'deleteOwnJourney',
      ],
      60,
      'Too many requests. Try again in a minute.',
      'user',
    ),
    ...perFunction(['followView'], 120, 'Too many requests. Try again in a minute.'),
    ...perFunction(
      ['followEmail', 'followMail', 'setFollowMail'],
      20,
      'Too many requests. Try again in a minute.',
    ),
    // A found tag's page, without an account.
    ...perFunction(['foundTag'], 60, 'Too many requests. Try again in a minute.'),
    // The recipient's page, without an account: per address, like partner pages.
    ...perFunction(['postcardByToken'], 120, 'Too many requests. Try again in a minute.'),
  ];
}

/**
 * Gives rows saved before file fields were protected their key-free copy
 * (`fileInfoFields`); new saves get it from the classes' beforeSave triggers.
 */
async function backfillFileInfo(db: Db) {
  for (const { className, field, info } of fileInfoFields) {
    await db
      .collection(className)
      .updateMany({ [field]: { $exists: true }, [info]: { $exists: false } }, [
        { $set: { [info]: `$${field}` } },
        { $unset: storageOnlyFields.map((k) => `${info}.${k}`) },
      ]);
  }
}

async function ensureIndexes(databaseURI: string, logger: Logger) {
  const client = new MongoClient(databaseURI);
  try {
    await client.connect();
    const db = client.db();
    await backfillFileInfo(db);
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
    auth: {
      keycloak: {
        module: keycloakEnabled(config) ? keycloakAuthAdapter(verify) : disabledKeycloakAdapter(),
      },
    },
    enableAnonymousUsers: false,
    allowClientClassCreation: false,
    enforcePrivateUsers: true,
    sessionLength: config.SESSION_LENGTH_SECONDS,
    extendSessionOnUse: true,
    expireInactiveSessions: true,
    allowOrigin: config.CORS_ORIGINS,
    routeAllowList: clientRoutes,
    // The visitor's address behind the ingress, for the limits below, audit IP
    // hashes and `masterKeyIps` (docs/plans/security-review.md, S3).
    trustProxy: config.TRUST_PROXY,
    // With several server replicas the counts live in Redis, so they add up.
    rateLimit: rateLimits().map((limit) =>
      config.LIVEQUERY_REDIS_URL ? { ...limit, redisUrl: config.LIVEQUERY_REDIS_URL } : limit,
    ),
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
      // A backstop: subscriptions with a `$regex` are refused (requestComplexity
      // below and cloud/liveQuery.ts), and each regex Parse would still run
      // blocks the server for at most this long (security-review-2.md, S23).
      regexTimeout: 10,
    },
    // Parse Files are not used: uploads go to POST /uploads and live in the
    // app's own store (src/files/store.ts), read through `fileUrls`. Parse keeps
    // its default adapter, on a bucket the app never writes to, and serves
    // nothing: its file route hands any stored object to anyone who knows the
    // name (docs/plans/security-review.md, S1). server.ts also refuses
    // /parse/files before Parse sees the request.
    fileUpload: {
      enableForPublic: false,
      enableForAnonymousUser: false,
      enableForAuthenticatedUser: false,
      allowedFileUrlDomains: [],
    },
    fileDownload: {
      enableForPublic: false,
      enableForAnonymousUser: false,
      enableForAuthenticatedUser: false,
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
    // Bodies are limited and read in server.ts before Parse (security-review-2.md, S24);
    // Parse's own limit says the same.
    maxUploadSize: `${PARSE_BODY_LIMIT_BYTES / 1024}kb`,
    requestComplexity: {
      // Nothing in the app queries with `$regex`, and a slow pattern on a live
      // subscription stalled every save (security-review-2.md, S23).
      allowRegex: false,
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
    // These lines print a call's inputs and results in clear: sign-in codes,
    // link tokens, PINs, session tokens, health data. Failed calls are logged
    // without them by `logFailedCalls` (docs/plans/security-review.md, S2).
    logLevels: {
      cloudFunctionError: 'silent',
      cloudFunctionSuccess: 'silent',
      triggerBeforeError: 'silent',
      triggerBeforeSuccess: 'silent',
      triggerAfter: 'silent',
    },
    ...(config.MASTER_KEY_IPS?.length ? { masterKeyIps: config.MASTER_KEY_IPS } : {}),
    // In production, no log files: they would hold request inputs (PROGRESS.md, Phase 2
    // findings) and need a writable folder. pino writes structured logs to stdout instead.
    ...(config.NODE_ENV === 'production' ? { logsFolder: null } : {}),
    verifyServerUrl: false,
  };
}
