import type { CloudDeps, ParseSdk } from '../types';
import { registerReceipts } from './receipts';
import { registerSoundtrack } from './soundtrack';

/** In good company (docs/plans/in-good-company.md). */
export function registerCompany(Parse: ParseSdk, deps: CloudDeps) {
  registerSoundtrack(Parse);
  registerReceipts(Parse, deps);
}
