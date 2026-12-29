import { plainName } from './earlier';

/**
 * The trip's soundtrack (docs/plans/in-good-company.md, section 4): songs the
 * members add by hand and one shared playlist, a link that opens where the
 * music is. Nothing is loaded from a music service.
 */

export const MAX_SONGS_PER_MEMBER = 5;
export const MAX_SONGS_PER_TRIP = 500;

/** Where a shared playlist may live: its name, its hosts, and what its links look like. */
const services = [
  { name: 'Spotify', hosts: ['open.spotify.com', 'spotify.link'] },
  { name: 'Apple Music', hosts: ['music.apple.com'] },
  { name: 'YouTube Music', hosts: ['music.youtube.com'] },
  { name: 'YouTube', hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com'] },
  { name: 'Tidal', hosts: ['tidal.com', 'www.tidal.com', 'listen.tidal.com'] },
  { name: 'Deezer', hosts: ['deezer.com', 'www.deezer.com', 'link.deezer.com'] },
  { name: 'SoundCloud', hosts: ['soundcloud.com', 'www.soundcloud.com', 'on.soundcloud.com'] },
  { name: 'Qobuz', hosts: ['open.qobuz.com', 'play.qobuz.com'] },
  {
    name: 'Amazon Music',
    hosts: ['com', 'co.uk', 'de', 'fr', 'it', 'es', 'se', 'nl', 'ca', 'co.jp', 'com.au'].map(
      (end) => `music.amazon.${end}`,
    ),
  },
] as const;

/** For the organizer who pastes a link the app does not know. */
export const musicServices: readonly string[] = services.map((s) => s.name);

export interface Playlist {
  url: string;
  /** The service's own name, the same in every language. */
  service: string;
}

/**
 * The playlist a link leads to, or null when it is not one of the known music
 * services over https. What services add to a link to know who shared it is
 * left out; YouTube's `list` is the playlist itself and stays.
 */
export function playlistOf(link: string): Playlist | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const service = services.find((s) => (s.hosts as readonly string[]).includes(url.hostname));
  if (!service || url.pathname === '/') return null;
  const list = url.searchParams.get('list');
  if (service.name.startsWith('YouTube') && !/^[\w-]{2,100}$/.test(list ?? '')) return null;
  const query = service.name.startsWith('YouTube') ? `?list=${list}` : '';
  return { url: `https://${url.hostname}${url.pathname}${query}`, service: service.name };
}

export interface SongFacts {
  title: string;
  artist: string | null;
}

/** The same song, however it was typed: capitals, accents and spaces aside. */
export function sameSong(a: SongFacts, b: SongFacts): boolean {
  const key = (s: SongFacts) => plainName(s.title) || s.title;
  const by = (s: SongFacts) => plainName(s.artist ?? '');
  // Somebody who left the artist out most likely means the one that is there.
  return key(a) === key(b) && (by(a) === by(b) || !by(a) || !by(b));
}

/** The most loved first; among equals the one that has been there longest. */
export function songOrder<T extends { hearts: readonly string[]; createdAt: string }>(
  songs: readonly T[],
): T[] {
  return [...songs].sort(
    (a, b) => b.hearts.length - a.hearts.length || a.createdAt.localeCompare(b.createdAt),
  );
}
