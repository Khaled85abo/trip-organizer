import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { MongoClient } from 'mongodb';
import Parse from 'parse/node';
import { loadConfig } from '../config';
import { smtpMailer } from '../email/mailer';
import { createFileStore } from '../files/store';
import { createLogger } from '../logger';
import type { ParseSdk } from '../cloud/types';
import { runDeliveries } from '../delivery/queue';
import { runAllJobs } from './jobs';

/**
 * The background worker: the same image as the server with a different
 * command (docs/06-architecture.md#background-worker). It runs every job once
 * a minute; each job is idempotent and safe alongside other workers.
 */
const rootEnv = resolve(import.meta.dirname, '../../../../.env');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const config = loadConfig();
const logger = createLogger(config.LOG_LEVEL).child({ process: 'worker' });
Parse.initialize(config.PARSE_APP_ID, undefined, config.PARSE_MASTER_KEY);
Parse.serverURL = config.PARSE_SERVER_URL;

const mongo = new MongoClient(config.DATABASE_URI);
await mongo.connect();
const files = createFileStore(
  config,
  new URL(config.PARSE_PUBLIC_SERVER_URL ?? config.PARSE_SERVER_URL).origin,
);
const ctx = {
  Parse: Parse as unknown as ParseSdk,
  db: mongo.db(),
  deps: {
    logger,
    mailer: smtpMailer(config.SMTP_URL, config.MAIL_FROM, logger),
    config,
    files,
    fetch: globalThis.fetch,
    verify: () => Promise.reject(new Error('The worker does not verify tokens')),
  },
};

let stopping = false;
async function tick() {
  try {
    const result = await runAllJobs(ctx);
    logger.debug({ result }, 'Jobs ran');
  } catch (err) {
    logger.error({ err: (err as Error).message }, 'Jobs failed');
  }
  if (!stopping) timer = setTimeout(tick, 60_000);
}
let timer = setTimeout(tick, 2_000);

// Notifications' emails and pushes (docs/plans/web-push.md, D14): every 2 seconds,
// apart from the minute's jobs, so a safety check never waits behind a backup.
async function deliver() {
  try {
    const sent = await runDeliveries(ctx);
    if (sent) logger.debug({ sent }, 'Deliveries sent');
  } catch (err) {
    logger.error({ err: (err as Error).message }, 'Deliveries failed');
  }
  if (!stopping) deliveryTimer = setTimeout(deliver, 2_000);
}
// A media-only worker (video work) leaves them to the core workers.
let deliveryTimer = config.WORKER_JOBS === 'media' ? undefined : setTimeout(deliver, 1_000);
logger.info('Worker started');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    stopping = true;
    clearTimeout(timer);
    clearTimeout(deliveryTimer);
    void Promise.allSettled([mongo.close(), files.close()]).finally(() => process.exit(0));
  });
}
