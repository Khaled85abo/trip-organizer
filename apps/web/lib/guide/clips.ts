import manifest from './clips.json';
import { shotLocale } from './shots';

/**
 * The guide's clips (docs/plans/guide.md, 5): a few seconds of a real gesture,
 * recorded by `npm run guide:capture` into `public/guide/clips/<locale>/` as
 * MP4 and WebM with a poster. Light mode only: they are short.
 */
export interface ClipInfo {
  width: number;
  height: number;
  seconds: number;
  for: string;
}

const clips = manifest as Record<string, ClipInfo>;

export function clipInfo(id: string): ClipInfo | undefined {
  return clips[id];
}

export function clipSources(id: string, locale: string) {
  const base = `/guide/clips/${shotLocale(locale)}/${id}`;
  return { mp4: `${base}.mp4`, webm: `${base}.webm`, poster: `${base}-poster.webp` };
}
