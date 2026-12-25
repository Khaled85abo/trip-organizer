import { pipeline } from 'node:stream/promises';
import { Router } from 'express';
import {
  isOrganizerRole,
  objectIdSchema,
  pickText,
  toLanguage,
  utcToZonedDate,
  type StoredFile,
  type TranslatableText,
  type TripMemberRole,
} from '@trip-organizer/shared';
import { audit, master, type ParseObject } from '../cloud/context';
import { downloadName, variantKey } from '../cloud/files/files';
import type { ParseSdk } from '../cloud/types';
import type { ServerConfig } from '../config';
import { verifyExport } from '../files/exportLink';
import { contentDisposition, mediaSigningSecret, type FileStore } from '../files/store';
import { zipReadable, type ZipEntry } from '../files/zip';
import type { Logger } from '../logger';

/**
 * `GET /exports/trip-media/<tripId>?u&exp&sig`: every photo and video a
 * member can see on a trip, as one ZIP of full-quality originals
 * (docs/04-features.md#photos-and-videos). Folders per day, files named by
 * time and who added them, and a `captions.txt` so the archive explains
 * itself in twenty years. The link comes from `mediaArchiveLink`.
 */
export function exportRoutes({
  Parse: getParse,
  config,
  logger,
  files,
}: {
  Parse: () => ParseSdk;
  config: ServerConfig;
  logger: Logger;
  files: FileStore;
}): Router {
  const router = Router();
  const secret = mediaSigningSecret(config);
  /** People downloading right now: one archive at a time each (S31). */
  const downloading = new Set<string>();

  router.get('/exports/trip-media/:tripId', async (req, res) => {
    const Parse = getParse();
    const tripId = objectIdSchema.safeParse(req.params.tripId);
    if (!tripId.success) return res.status(404).json({ error: 'NOT_FOUND' });
    const verified = verifyExport(secret, tripId.data, req.query);
    if (typeof verified === 'string') return res.status(403).json({ error: verified });
    if (downloading.has(verified.userId)) return res.status(429).json({ error: 'RATE_LIMITED' });
    downloading.add(verified.userId);
    try {
      const trip = await new Parse.Query('Trip').get(tripId.data, master).catch(() => null);
      const member = trip
        ? await new Parse.Query('TripMember')
            .equalTo('trip', trip)
            .equalTo('user', Parse.User.createWithoutData(verified.userId))
            .first(master)
        : null;
      if (!trip || !member) return res.status(403).json({ error: 'FORBIDDEN' });
      const organizer = isOrganizerRole(member.get('role') as TripMemberRole);

      const [photos, members, activities] = await Promise.all([
        new Parse.Query('Photo')
          .equalTo('trip', trip)
          .ascending('takenAt')
          .limit(10_000)
          .find(master),
        new Parse.Query('TripMember').equalTo('trip', trip).limit(1000).find(master),
        new Parse.Query('Activity').equalTo('trip', trip).limit(1000).find(master),
      ]);
      // What the member sees on the wall: hidden ones only for organizers and their uploader.
      const visible = photos.filter(
        (p) => !p.get('hidden') || organizer || (p.get('uploader') as ParseObject).id === member.id,
      );
      const locale = toLanguage(req.query.lang);
      const tripTitle = pickText(trip.get('title') as TranslatableText, locale);
      const zone = trip.get('timeZone') as string;
      const nameOf = new Map(
        members.map((m) => [m.id, ((m.get('displayName') as string) ?? '').split(/\s+/)[0]]),
      );
      const titleOf = new Map(
        activities.map((a) => [a.id, pickText(a.get('title') as TranslatableText, locale)]),
      );
      const local = (date: Date) =>
        new Intl.DateTimeFormat('sv-SE', {
          timeZone: zone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
          .format(date)
          .replace(':', '.');

      // Files being read: closed when the download stops. Destroying the archive
      // alone does not reach a file that is waiting for data (S31).
      const open = new Set<{ destroy(): void }>();
      res.once('close', () => {
        for (const body of open) body.destroy();
      });
      const track = <T extends { destroy(): void; once(e: 'close', f: () => void): unknown }>(
        body: T | null,
      ) => {
        if (body) {
          open.add(body);
          body.once('close', () => open.delete(body));
        }
        return body;
      };

      const captions: string[] = [`${tripTitle}`, ''];
      const entries: ZipEntry[] = visible.map((photo, i) => {
        const file = photo.get('file') as StoredFile;
        const { key, type } = variantKey(file, 'original');
        const takenAt = (photo.get('takenAt') as Date | undefined) ?? photo.createdAt!;
        const day = utcToZonedDate(takenAt, zone);
        const who = nameOf.get((photo.get('uploader') as ParseObject).id!) ?? '';
        const activity = titleOf.get((photo.get('activity') as ParseObject | undefined)?.id ?? '');
        const n = String(i + 1).padStart(3, '0');
        const name = downloadName(`${local(takenAt)} ${who} ${n}`.trim(), type);
        const path = `${tripTitle}/${day}${activity ? ` ${activity}` : ''}/${name}`;
        const caption = photo.get('caption') as string | undefined;
        captions.push(
          `${day}${activity ? ` ${activity}` : ''}/${name}${caption ? `: ${caption}` : ''} (${who})`,
        );
        return {
          name: path,
          date: takenAt,
          open: async () => track((await files.get(key).catch(() => null))?.body ?? null),
        };
      });
      entries.push({
        name: `${tripTitle}/captions.txt`,
        date: new Date(),
        open: async () => Buffer.from(`${captions.join('\n')}\n`, 'utf8'),
      });

      await audit(Parse, {
        trip,
        actorType: 'user',
        actor: verified.userId,
        action: 'export_media',
        target: `${visible.length} files`,
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        contentDisposition('attachment', `${tripTitle.slice(0, 80)}.zip`),
      );
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      // `pipeline` destroys the archive when the download stops, which closes
      // the file being read; `pipe` only unhooked it and kept it open (S31).
      await pipeline(zipReadable(entries), res).catch((err: Error & { code?: string }) => {
        if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') {
          logger.error({ err: err.message }, 'Media export failed');
        }
        res.destroy();
      });
    } catch (err) {
      logger.error({ err: (err as Error).message }, 'Media export failed');
      if (!res.headersSent) res.status(500).json({ error: 'GENERIC' });
    } finally {
      downloading.delete(verified.userId);
    }
  });

  return router;
}
