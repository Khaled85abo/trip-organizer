import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { JWTVerifyGetKey } from 'jose';
import { ParseServer } from 'parse-server';
import type { ServerConfig } from './config';
import { createKeycloakVerifier } from './auth/keycloakVerifier';
import { createFileStore } from './files/store';
import { GuardedWebSocketAdapter } from './http/liveSocket';
import {
  answerBodyErrors,
  devHostsOnly,
  limitByNetwork,
  limitLargeBodies,
  PARSE_FILES_ROUTE,
  parseBodies,
  refuseProxiedMasterKey,
} from './http/parseGuards';
import { registerHttpRoutes } from './http/routes';
import { securityHeaders } from './http/securityHeaders';
import { smtpMailer, type Mailer } from './email/mailer';
import { createLogger } from './logger';
import { buildParseOptions } from './parseOptions';
import type { ParseSdk } from './cloud/types';

export interface StartOptions {
  /** Injected key set for tests; production uses the realm's JWKS. */
  jwks?: JWTVerifyGetKey;
  /** Listen port. 0 picks a free one (tests). Defaults to config.PORT. */
  port?: number;
  /** Outgoing mail. Tests collect messages in memory. */
  mailer?: Mailer;
  /** Outgoing HTTP to third parties (weather, geocoding, push). Tests inject a stub. */
  fetch?: typeof fetch;
}

/**
 * Starts Parse Server (REST + Cloud Code) and LiveQuery (WebSocket) on one
 * HTTP server under `/parse` (docs/06-architecture.md#local-development).
 */
export async function startServer(config: ServerConfig, options: StartOptions = {}) {
  const logger = createLogger(config.LOG_LEVEL);
  const app = express();
  app.disable('x-powered-by');
  // The visitor's address behind the ingress (and `req.secure` for HSTS). Parse's
  // own app gets the same setting through `trustProxy` (parseOptions.ts).
  app.set('trust proxy', config.TRUST_PROXY);
  // The master key is for the worker, which calls the server directly. Anything
  // that came through a proxy (the ingress, the web app) never carries it: refuse
  // it even if it would pass `masterKeyIps` (docs/plans/security-review.md, S6).
  // Headers and Basic auth here; `_MasterKey` in a body once `/parse` has read it.
  if (config.NODE_ENV === 'development') app.use(devHostsOnly(config.DEV_ALLOWED_HOSTS));
  app.use(refuseProxiedMasterKey);
  app.use(securityHeaders);

  let ready = false;
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.get('/readyz', (_req, res) => {
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'starting' });
  });

  const httpServer = http.createServer(app);
  // The largest videos take long to arrive on a slow connection: Node's default
  // of 5 minutes for a whole request cut them off, leaving their temporary files
  // behind. Requests may take an hour (the ingress's limit); a connection that
  // sends and receives nothing for 5 minutes is closed, which also ends stalled
  // downloads (docs/plans/security-review-2.md, S26 and S31).
  httpServer.requestTimeout = 60 * 60_000;
  httpServer.timeout = 5 * 60_000;
  await new Promise<void>((resolve) => httpServer.listen(options.port ?? config.PORT, resolve));
  const port = (httpServer.address() as AddressInfo).port;
  const serverURL = options.port === 0 ? `http://127.0.0.1:${port}/parse` : config.PARSE_SERVER_URL;

  const verify = createKeycloakVerifier({
    issuer: config.KEYCLOAK_ISSUER,
    clientId: config.KEYCLOAK_CLIENT_ID,
    ...(options.jwks ? { jwks: options.jwks } : {}),
  });
  let parse: ParseSdk | undefined;
  const mailer = options.mailer ?? smtpMailer(config.SMTP_URL, config.MAIL_FROM, logger);
  const publicBaseUrl = new URL(config.PARSE_PUBLIC_SERVER_URL ?? serverURL).origin;
  const files = createFileStore(config, publicBaseUrl);
  const outbound = options.fetch ?? globalThis.fetch;
  const parseOptions = await buildParseOptions({
    config,
    serverURL,
    verify,
    logger,
    mailer,
    files,
    fetch: outbound,
    onCloud: (p) => (parse = p),
  });

  // `ParseServer` is a factory. The options cast covers settings newer than the shipped types (routeAllowList).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const parseServer = ParseServer(parseOptions as any);
  await parseServer.start();
  const parseApp = parseServer.app;
  parseApp.disable('x-powered-by');
  // Parse Files are not used, and Parse mounts its file route ahead of its own
  // route allow-list: refuse it here, whatever Parse's defaults become
  // (docs/plans/security-review.md, S1), doubled slashes included (S48).
  app.use((req, res, next) => {
    if (PARSE_FILES_ROUTE.test(req.path)) res.status(404).json({ error: 'NOT_FOUND' });
    else next();
  });
  // Bodies are size-limited, counted and read here, before Parse, so a body's
  // `_MasterKey` is refused too (docs/plans/security-review-2.md, S24 and S27).
  app.use(
    '/parse',
    limitByNetwork(),
    limitLargeBodies(),
    ...parseBodies,
    refuseProxiedMasterKey,
    parseApp,
    answerBodyErrors,
  );
  registerHttpRoutes(app, {
    Parse: () => {
      if (!parse) throw new Error('Cloud Code did not load');
      return parse;
    },
    config,
    logger,
    files,
  });

  const liveQueryServer = await ParseServer.createLiveQueryServer(
    httpServer,
    {
      appId: config.PARSE_APP_ID,
      masterKey: config.PARSE_MASTER_KEY,
      serverURL,
      ...(config.LIVEQUERY_REDIS_URL ? { redisURL: config.LIVEQUERY_REDIS_URL } : {}),
      // Message size, subscriptions and messages per connection (security-review-2.md, S23, S24).
      wssAdapter: GuardedWebSocketAdapter,
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    parseOptions as any,
  );

  ready = true;
  logger.info({ serverURL }, 'Parse Server and LiveQuery are ready');

  async function close() {
    ready = false;
    // handleShutdown closes the HTTP server, LiveQuery, and the database,
    // files and cache adapters. It expects the servers startApp would have set.
    Object.assign(parseServer, { server: httpServer, liveQueryServer });
    httpServer.closeAllConnections();
    await parseServer.handleShutdown();
    await files.close();
  }

  if (!parse) throw new Error('Cloud Code did not load');
  return { app, httpServer, port, serverURL, logger, parse, mailer, files, close };
}
