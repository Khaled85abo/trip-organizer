import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Router } from 'express';
import sharp from 'sharp';
import {
  isOrganizerRole,
  objectIdSchema,
  pickText,
  receiptNumber,
  toCsv,
  toLanguage,
  utcToZonedDate,
  type Language,
  type ReceiptStatus,
  type StoredFile,
  type TranslatableText,
  type TripMemberRole,
} from '@trip-organizer/shared';
import { audit, master, type ParseObject } from '../cloud/context';
import { downloadName, variantKey } from '../cloud/files/files';
import type { ParseSdk } from '../cloud/types';
import type { ServerConfig } from '../config';
import { verifyExport, type ExportKind } from '../files/exportLink';
import { imageGate, imagePixels, MAX_PIXELS } from '../files/process';
import { contentDisposition, mediaSigningSecret, type FileStore } from '../files/store';
import { zipReadable, type ZipEntry } from '../files/zip';
import { serverMessages } from '../i18n/messages';
import type { Logger } from '../logger';

/** What one export knows: who asks, about which trip, in which language, and how to read a file. */
interface ExportContext {
  Parse: ParseSdk;
  trip: ParseObject;
  member: ParseObject;
  locale: Language;
  tripTitle: string;
  read: (key: string) => Promise<Readable | null>;
}

interface ExportContent {
  /** The archive's own name, without `.zip`. */
  name: string;
  /** For the change log. */
  action: string;
  count: number;
  entries: ZipEntry[];
}

/**
 * `GET /exports/trip-media/<tripId>?u&exp&sig`: every photo and video a
 * member can see on a trip, as one ZIP of full-quality originals
 * (docs/04-features.md#photos-and-videos). Folders per day, files named by
 * time and who added them, and a `captions.txt` so the archive explains
 * itself in twenty years. The link comes from `mediaArchiveLink`.
 *
 * `GET /exports/receipts/<tripId>`: the receipts' file for finance, for
 * organizers. The link comes from `receiptsFileLink`.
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

  /**
   * One signed download as a ZIP. `entriesOf` says what goes into it, once the
   * link and the membership have been checked.
   */
  const serve = (
    kind: ExportKind,
    access: (role: TripMemberRole) => boolean,
    entriesOf: (context: ExportContext) => Promise<ExportContent>,
  ) =>
    router.get(`/exports/${kind}/:tripId`, async (req, res) => {
      const Parse = getParse();
      const tripId = objectIdSchema.safeParse(req.params.tripId);
      if (!tripId.success) return res.status(404).json({ error: 'NOT_FOUND' });
      const verified = verifyExport(secret, kind, tripId.data, req.query);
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
        if (!trip || !member || !access(member.get('role') as TripMemberRole))
          return res.status(403).json({ error: 'FORBIDDEN' });

        // Files being read: closed when the download stops. Destroying the archive
        // alone does not reach a file that is waiting for data (S31).
        const open = new Set<{ destroy(): void }>();
        res.once('close', () => {
          for (const body of open) body.destroy();
        });
        const read = async (key: string) => {
          const body = (await files.get(key).catch(() => null))?.body ?? null;
          if (body) {
            open.add(body);
            body.once('close', () => open.delete(body));
          }
          return body;
        };

        const locale = toLanguage(req.query.lang);
        const tripTitle = pickText(trip.get('title') as TranslatableText, locale);
        const content = await entriesOf({ Parse, trip, member, locale, tripTitle, read });
        await audit(Parse, {
          trip,
          actorType: 'user',
          actor: verified.userId,
          action: content.action,
          target: `${content.count} files`,
        });
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader(
          'Content-Disposition',
          contentDisposition('attachment', `${content.name.slice(0, 80)}.zip`),
        );
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        // `pipeline` destroys the archive when the download stops, which closes
        // the file being read; `pipe` only unhooked it and kept it open (S31).
        await pipeline(zipReadable(content.entries), res).catch(
          (err: Error & { code?: string }) => {
            if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') {
              logger.error({ err: err.message, kind }, 'Export failed');
            }
            res.destroy();
          },
        );
      } catch (err) {
        logger.error({ err: (err as Error).message, kind }, 'Export failed');
        if (!res.headersSent) res.status(500).json({ error: 'GENERIC' });
      } finally {
        downloading.delete(verified.userId);
      }
    });

  serve('trip-media', () => true, mediaEntries);
  // Receipts are the organizers' (docs/plans/in-good-company.md, section 7).
  serve('receipts', isOrganizerRole, receiptEntries);

  return router;
}

/** Every photo and video the member can see, in folders per day. */
async function mediaEntries({
  Parse,
  trip,
  member,
  locale,
  tripTitle,
  read,
}: ExportContext): Promise<ExportContent> {
  const organizer = isOrganizerRole(member.get('role') as TripMemberRole);
  const [photos, members, activities] = await Promise.all([
    new Parse.Query('Photo').equalTo('trip', trip).ascending('takenAt').limit(10_000).find(master),
    new Parse.Query('TripMember').equalTo('trip', trip).limit(1000).find(master),
    new Parse.Query('Activity').equalTo('trip', trip).limit(1000).find(master),
  ]);
  // What the member sees on the wall: hidden ones only for organizers and their uploader.
  const visible = photos.filter(
    (p) => !p.get('hidden') || organizer || (p.get('uploader') as ParseObject).id === member.id,
  );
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
      open: () => read(key),
    };
  });
  entries.push({
    name: `${tripTitle}/captions.txt`,
    date: new Date(),
    open: async () => Buffer.from(`${captions.join('\n')}\n`, 'utf8'),
  });
  return { name: tripTitle, action: 'export_media', count: visible.length, entries };
}

/**
 * What finance needs: a list of the receipts that were approved or paid back,
 * and their pictures under the same numbers. Pictures are JPEG here, which
 * every bookkeeping program takes; PDFs stay as they are.
 */
async function receiptEntries({
  Parse,
  trip,
  locale,
  tripTitle,
  read,
}: ExportContext): Promise<ExportContent> {
  const receipts = await new Parse.Query('Receipt')
    .equalTo('trip', trip)
    .containedIn('status', ['approved', 'paid'] satisfies ReceiptStatus[])
    .include('tripMember', 'decidedBy')
    .ascending('number')
    .limit(10_000)
    .find(master);
  const words = serverMessages[locale].receipts;
  const folder = tripTitle.slice(0, 80);
  const nameOf = (row: ParseObject, field: string) =>
    ((row.get(field) as ParseObject | undefined)?.get('displayName') as string | undefined) ?? '';
  const rows: unknown[][] = [];
  const entries: ZipEntry[] = receipts.map((receipt) => {
    const number = receiptNumber(receipt.get('number') as number);
    const file = receipt.get('file') as StoredFile;
    const picture = file.contentType.startsWith('image/');
    const amount = receipt.get('amount') as number;
    const currency = receipt.get('currency') as string;
    const name = downloadName(
      `${number} ${nameOf(receipt, 'tripMember')} ${amount} ${currency}`,
      picture ? 'image/jpeg' : file.contentType,
    );
    const status = receipt.get('status') as 'approved' | 'paid';
    rows.push([
      number,
      nameOf(receipt, 'tripMember'),
      receipt.get('what'),
      receipt.get('day'),
      amount,
      currency,
      words.status[status],
      nameOf(receipt, 'decidedBy'),
      (receipt.get('decidedAt') as Date | undefined)?.toISOString().slice(0, 10),
      receipt.get('note'),
      name,
    ]);
    return {
      name: `${folder}/${name}`,
      date: receipt.createdAt!,
      open: async () => {
        const body = await read(file.key);
        if (!body || !picture) return body;
        const bytes = Buffer.concat(await body.toArray());
        return imageGate.run(await imagePixels(bytes), () =>
          sharp(bytes, { limitInputPixels: MAX_PIXELS }).jpeg({ quality: 88 }).toBuffer(),
        );
      },
    };
  });
  const { columns } = words;
  const list = toCsv([
    [
      columns.number,
      columns.member,
      columns.what,
      columns.day,
      columns.amount,
      columns.currency,
      columns.status,
      columns.decidedBy,
      columns.decidedOn,
      columns.note,
      columns.file,
    ],
    ...rows,
  ]);
  entries.unshift({
    name: `${folder}/${words.file}.csv`,
    date: new Date(),
    open: async () => Buffer.from(list, 'utf8'),
  });
  return {
    name: `${words.file} ${tripTitle}`,
    action: 'export_receipts',
    count: receipts.length,
    entries,
  };
}
