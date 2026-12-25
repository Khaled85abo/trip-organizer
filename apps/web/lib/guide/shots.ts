import manifest from './shots.json';

/**
 * The guide's captured screens (docs/plans/guide.md, 5.1). `shots.json` is
 * written by `npm run guide:capture`: each shot's device, size, and the boxes
 * of its anchors per language, in percent of the screen, for the hotspots.
 * The pictures are in `public/guide/shots/<locale>/<mode>/<id>.webp`.
 */
export interface ShotBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ShotInfo {
  device: 'phone' | 'desktop';
  width: number;
  height: number;
  for: string;
  anchors: Partial<Record<string, Record<string, ShotBox>>>;
}

const shots = manifest as Record<string, ShotInfo>;

export function shotInfo(id: string): ShotInfo | undefined {
  return shots[id];
}

export function shotIds(): string[] {
  return Object.keys(shots);
}

/** Captured languages; the others show the English screens. */
const capturedLocales = ['en', 'sv', 'ar', 'fi', 'fa', 'fr', 'de', 'tr', 'es', 'ru'];

export function shotLocale(locale: string): string {
  return capturedLocales.includes(locale) ? locale : 'en';
}

export function shotSrc(id: string, locale: string, mode: 'light' | 'dark'): string {
  return `/guide/shots/${shotLocale(locale)}/${mode}/${id}.webp`;
}

/** An anchor's box for this language, falling back to the English capture's. */
export function shotAnchor(info: ShotInfo, locale: string, name: string): ShotBox | undefined {
  return info.anchors[shotLocale(locale)]?.[name] ?? info.anchors.en?.[name];
}
