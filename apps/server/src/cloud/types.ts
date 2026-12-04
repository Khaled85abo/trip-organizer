import type ParseNode from 'parse/node';
import type { ServerConfig } from '../config';
import type { Mailer } from '../email/mailer';
import type { Logger } from '../logger';
import type { KeycloakVerifier } from '../auth/keycloakVerifier';
import type { FileStore } from '../files/store';

/** The Parse SDK instance Parse Server hands to Cloud Code. */
export type ParseSdk = typeof ParseNode;

export interface CloudDeps {
  verify: KeycloakVerifier;
  logger: Logger;
  mailer: Mailer;
  config: ServerConfig;
  /** Where uploaded files live: S3 (MinIO locally) or MongoDB GridFS. */
  files: FileStore;
  /** Outgoing HTTP to third parties (weather, geocoding, push). Tests inject a stub. */
  fetch: typeof fetch;
}
