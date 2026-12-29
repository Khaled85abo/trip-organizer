import {
  addSongInputSchema,
  heartSongInputSchema,
  MAX_SONGS_PER_MEMBER,
  MAX_SONGS_PER_TRIP,
  sameSong,
  savePlaylistInputSchema,
  songIdInputSchema,
} from '@trip-organizer/shared';
import {
  assertWritable,
  findAll,
  keyedLock,
  master,
  objectAccess,
  organizerAccess,
  requireUser,
  tripAccess,
  tripAcl,
  type ParseObject,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import type { ParseSdk } from '../types';

/**
 * The trip's soundtrack (docs/plans/in-good-company.md, section 4): the
 * organizers' link to a shared playlist, and songs from everyone. The server
 * calls no music service: a song is what somebody typed.
 */
export function registerSoundtrack(Parse: ParseSdk) {
  const lock = keyedLock();

  Parse.Cloud.define('savePlaylist', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId, url } = parseInput(savePlaylistInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    assertWritable(trip);
    if (url) trip.set('playlist', url);
    else trip.unset('playlist');
    await trip.save(null, master);
    return { url };
  });

  Parse.Cloud.define('addSong', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId, title, artist, note } = parseInput(addSongInputSchema, request.params);
    const { trip, member } = await tripAccess(Parse, tripId, user);
    assertWritable(trip);
    // One at a time: two who add the same song in the same moment get one between them.
    const release = await lock(tripId);
    try {
      const songs = await findAll(new Parse.Query('Song').equalTo('trip', trip));
      const wanted = { title, artist: artist || null };
      if (
        songs.some((s) =>
          sameSong(wanted, {
            title: s.get('title') as string,
            artist: (s.get('artist') as string | undefined) ?? null,
          }),
        )
      )
        throw invalid('SONG_THERE');
      const mine = songs.filter((s) => (s.get('tripMember') as ParseObject).id === member.id);
      if (songs.length >= MAX_SONGS_PER_TRIP || mine.length >= MAX_SONGS_PER_MEMBER)
        throw invalid('TOO_MANY_SONGS');
      const song = new Parse.Object('Song');
      song.set({
        trip,
        tripMember: member,
        title,
        ...(artist ? { artist } : {}),
        ...(note ? { note } : {}),
        hearts: [member.id!],
      });
      song.setACL(tripAcl(Parse, tripId));
      await song.save(null, master);
      return { songId: song.id! };
    } finally {
      release();
    }
  });

  Parse.Cloud.define('removeSong', async (request) => {
    const user = requireUser(Parse, request.user);
    const { songId } = parseInput(songIdInputSchema, request.params);
    const {
      object: song,
      member,
      trip,
      isOrganizer,
    } = await objectAccess(Parse, 'Song', songId, user);
    if (!isOrganizer && (song.get('tripMember') as ParseObject).id !== member.id)
      throw forbidden('Only the person who added a song or an organizer can remove it.');
    assertWritable(trip);
    await song.destroy(master);
    return { removed: true };
  });

  Parse.Cloud.define('heartSong', async (request) => {
    const user = requireUser(Parse, request.user);
    const { songId, on } = parseInput(heartSongInputSchema, request.params);
    const { object: song, member, trip } = await objectAccess(Parse, 'Song', songId, user);
    assertWritable(trip);
    // One at a time in the database: two hearts in the same moment both count.
    if (on) song.addUnique('hearts', member.id!);
    else song.remove('hearts', member.id!);
    await song.save(null, master);
    return { hearts: ((song.get('hearts') as string[] | undefined) ?? []).length };
  });
}

/** A member who leaves takes their songs along, and their hearts for others'. */
export async function forgetInSoundtrack(Parse: ParseSdk, trip: ParseObject, member: ParseObject) {
  const own = await findAll(new Parse.Query('Song').equalTo('tripMember', member));
  if (own.length) await Parse.Object.destroyAll(own, master);
  const loved = await findAll(
    new Parse.Query('Song').equalTo('trip', trip).equalTo('hearts', member.id!),
  );
  for (const song of loved) song.remove('hearts', member.id!);
  if (loved.length) await Parse.Object.saveAll(loved, master);
}
