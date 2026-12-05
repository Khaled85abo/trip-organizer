import type { Express } from 'express';
import type { ParseSdk } from '../cloud/types';
import type { ServerConfig } from '../config';
import type { FileStore } from '../files/store';
import type { Logger } from '../logger';
import { exportRoutes } from './exports';
import { fileRoutes } from './uploads';

export interface HttpRouteDeps {
  /** The Parse SDK Cloud Code runs on; available once Parse Server has started. */
  Parse: () => ParseSdk;
  config: ServerConfig;
  logger: Logger;
  files: FileStore;
}

/**
 * Plain HTTP routes next to the Parse API on the same server: uploads and
 * signed media (src/http/uploads.ts), and in development the map extract.
 */
export function registerHttpRoutes(app: Express, deps: HttpRouteDeps) {
  app.use(fileRoutes(deps));
  app.use(exportRoutes(deps));
}
