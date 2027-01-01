import { describe, expect, it } from 'vitest';
import { playlistOf, sameSong, songOrder } from './soundtrack';

describe('a shared playlist', () => {
  it('is a link to a known music service, without who shared it', () => {
    expect(playlistOf(' https://open.spotify.com/playlist/37i9dQZF1DX?si=abc123&pt=9 ')).toEqual({
      url: 'https://open.spotify.com/playlist/37i9dQZF1DX',
      service: 'Spotify',
    });
    expect(playlistOf('https://music.youtube.com/playlist?list=PL_a-1&si=xyz')).toEqual({
      url: 'https://music.youtube.com/playlist?list=PL_a-1',
      service: 'YouTube Music',
    });
    expect(playlistOf('https://music.amazon.se/user-playlists/abc')?.service).toBe('Amazon Music');
  });
  it('is nothing else: another site, a look-alike, or another kind of address', () => {
    for (const link of [
      'https://example.com/playlist/1',
      'https://open.spotify.com.example.com/playlist/1',
      'https://open.spotify.com@example.com/playlist/1',
      'http://open.spotify.com/playlist/1',
      'https://open.spotify.com:8443/playlist/1',
      'https://open.spotify.com/',
      'https://www.youtube.com/watch?v=abc',
      'https://www.youtube.com/playlist?list=<script>',
      'javascript:alert(1)',
      'our playlist',
    ])
      expect(playlistOf(link), link).toBeNull();
  });
});

describe('songs', () => {
  it('are the same however they were typed', () => {
    const song = { title: 'Dancing Queen', artist: 'ABBA' };
    expect(sameSong(song, { title: ' dancing  queen', artist: 'Abba' })).toBe(true);
    expect(sameSong(song, { title: 'Dancing Queen', artist: null })).toBe(true);
    expect(sameSong(song, { title: 'Dancing Queen', artist: 'Someone else' })).toBe(false);
    expect(sameSong(song, { title: 'Waterloo', artist: 'ABBA' })).toBe(false);
  });
  it('stand with the most loved first, then the oldest', () => {
    const song = (createdAt: string, ...hearts: string[]) => ({ createdAt, hearts });
    expect(
      songOrder([song('3', 'a'), song('2', 'a', 'b'), song('1', 'b'), song('0')]).map(
        (s) => s.createdAt,
      ),
    ).toEqual(['2', '1', '3', '0']);
  });
});
