import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { JWTVerifyGetKey } from 'jose';
import { ParseServer } from 'parse-server';
import type { ServerConfig } from './config';
import { createKeycloakVerifier } from './auth/keycloakVerifier';
import { createFileStore } from './files/store';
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
  app.use(securityHeaders);

  let ready = false;
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.get('/readyz', (_req, res) => {
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'starting' });
  });

  const httpServer = http.createServer(app);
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
  app.use('/parse', parseApp);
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
