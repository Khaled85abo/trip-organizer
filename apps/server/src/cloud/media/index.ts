import type { CloudDeps, ParseSdk } from '../types';
import { registerFileClass } from '../files/files';
import { registerCover } from './cover';
import { registerDocuments } from './documents';
import { registerMediaExport } from './exports';
import { registerPhotos } from './photos';

/** Photos, the documents vault and the trip cover (docs/04-features.md#photos-p3, #documents-vault-p3). */
export function registerMedia(Parse: ParseSdk, deps: CloudDeps) {
  registerFileClass('Photo', 'file');
  registerFileClass('Document', 'file');
  registerPhotos(Parse, deps);
  registerDocuments(Parse, deps);
  registerCover(Parse, deps);
  registerMediaExport(Parse, deps);
}
