'use client';

import { useQuery } from '@tanstack/react-query';
import type {
  DocumentKind,
  FileInfo,
  FunFactPrompt,
  Interest,
  TripMemberRole,
} from '@trip-organizer/shared';
import { loadParse, type Parse } from './client';
import { KEPT_GC_TIME } from '@/lib/offline/keep';
import { useLiveInvalidation } from './liveQuery';
import { usePreview } from '@/lib/preview/preview';
import { useParseSession } from './ParseSessionProvider';

/**
 * Photos, documents and who's-who cards of a trip, read with the member's own
 * session: ACLs decide what comes back (hidden photos only for organizers and
 * the uploader, personal documents only for their owner and the organizers).
 * Writes go through Cloud functions. LiveQuery keeps each list current.
 */
type PObject = InstanceType<Parse['Object']>;
const id = (p: unknown) => (p as PObject | undefined)?.id ?? null;
/** What an organizer sees beyond the group, left out of a preview (lib/preview). */
const seenByAll = (items: PhotoItem[]) => items.filter((p) => !p.hidden);
const forTheGroup = (items: DocumentItem[]) => items.filter((d) => !d.memberId);

const tripPointer = (Parse: Parse, tripId: string) =>
  Parse.Object.extend('Trip').createWithoutData(tripId);

type FileMeta = Pick<
  FileInfo,
  'width' | 'height' | 'dominant' | 'contentType' | 'name' | 'size' | 'durationSec' | 'originalSize'
>;
/** Files arrive as `FileInfo` (`fileInfo`): what they are, never where they are stored. */
const fileMeta = (file: FileInfo | undefined): FileMeta | null =>
  file
    ? {
        contentType: file.contentType,
        size: file.size,
        ...(file.durationSec ? { durationSec: file.durationSec } : {}),
        ...(file.originalSize ? { originalSize: file.originalSize } : {}),
        ...(file.width ? { width: file.width, height: file.height } : {}),
        ...(file.dominant ? { dominant: file.dominant } : {}),
        ...(file.name ? { name: file.name } : {}),
      }
    : null;

export interface PhotoItem {
  id: string;
  uploaderId: string | null;
  activityId: string | null;
  caption: string | null;
  hidden: boolean;
  createdAt: string;
  /** When it was taken or filmed (from the camera), else when it was added. */
  takenAt: string;
  mediaType: 'photo' | 'video';
  /** A video waiting for (or failing) its playable copy. */
  processing: 'transcode' | 'failed' | null;
  file: FileMeta | null;
  /** The members (`TripMember`) who gave it a heart: the trip book shows the most loved ones. */
  hearts: string[];
}

export interface DocumentItem {
  id: string;
  kind: DocumentKind;
  title: string;
  note: string | null;
  /** Empty for a document the whole group sees. */
  memberId: string | null;
  activityId: string | null;
  createdById: string | null;
  qrPayload: string | null;
  file: FileMeta | null;
  updatedAt: string;
}

export interface MemberCard {
  id: string;
  displayName: string;
  role: TripMemberRole;
  about: string | null;
  funFacts: Partial<Record<FunFactPrompt, string>>;
  /** What they like. Missing in a copy the phone kept from before it existed. */
  interests?: Interest[];
  contact: { email?: string; phone?: string } | null;
  hasPhoto: boolean;
}

export const photosKey = (tripId: string) => ['trip', tripId, 'photos'] as const;
export const documentsKey = (tripId: string) => ['trip', tripId, 'documents'] as const;
export const directoryKey = (tripId: string) => ['trip', tripId, 'directory'] as const;

export function usePhotos(tripId: string) {
  const preview = usePreview(tripId);
  const { sessionToken } = useParseSession();
  const key = photosKey(tripId);
  useLiveInvalidation(
    (Parse) => new Parse.Query('Photo').equalTo('trip', tripPointer(Parse, tripId)),
    sessionToken,
    key,
    [tripId, 'Photo'],
  );
  return useQuery({
    queryKey: key,
    queryFn: async (): Promise<PhotoItem[]> => {
      const Parse = await loadParse();
      const rows = await new Parse.Query('Photo')
        .equalTo('trip', tripPointer(Parse, tripId))
        .descending('createdAt')
        .limit(5000)
        .find({ sessionToken });
      const items = rows.map((p): PhotoItem => {
        const createdAt = (p.createdAt ?? new Date()).toISOString();
        const takenAt = p.get('takenAt') as Date | undefined;
        const processing = p.get('processing') as string | undefined;
        return {
          id: p.id!,
          uploaderId: id(p.get('uploader')),
          activityId: id(p.get('activity')),
          caption: p.get('caption') ?? null,
          hidden: Boolean(p.get('hidden')),
          createdAt,
          takenAt: takenAt ? takenAt.toISOString() : createdAt,
          mediaType: p.get('mediaType') === 'video' ? ('video' as const) : ('photo' as const),
          processing: processing === 'transcode' || processing === 'failed' ? processing : null,
          file: fileMeta(p.get('fileInfo')),
          hearts: (p.get('hearts') as string[] | undefined) ?? [],
        };
      });
      // The newest moments first, by when they happened.
      return items.sort((a, b) => b.takenAt.localeCompare(a.takenAt));
    },
    ...(preview ? { select: seenByAll } : {}),
  });
}

export function useDocuments(tripId: string) {
  const preview = usePreview(tripId);
  const { sessionToken } = useParseSession();
  const key = documentsKey(tripId);
  useLiveInvalidation(
    (Parse) => new Parse.Query('Document').equalTo('trip', tripPointer(Parse, tripId)),
    sessionToken,
    key,
    [tripId, 'Document'],
  );
  return useQuery({
    queryKey: key,
    queryFn: () => fetchDocuments(tripId, sessionToken),
    gcTime: KEPT_GC_TIME,
    ...(preview ? { select: forTheGroup } : {}),
  });
}

/** The trip's documents the member may see; ACLs decide (an organizer sees members' too). */
export async function fetchDocuments(
  tripId: string,
  sessionToken: string,
): Promise<DocumentItem[]> {
  const Parse = await loadParse();
  const rows = await new Parse.Query('Document')
    .equalTo('trip', tripPointer(Parse, tripId))
    .ascending('title')
    .limit(1000)
    .find({ sessionToken });
  return rows.map((d) => ({
    id: d.id!,
    kind: d.get('kind'),
    title: d.get('title'),
    note: d.get('note') ?? null,
    memberId: id(d.get('tripMember')),
    activityId: id(d.get('activity')),
    createdById: id(d.get('createdBy')),
    qrPayload: d.get('qrPayload') ?? null,
    file: fileMeta(d.get('fileInfo')),
    updatedAt: (d.updatedAt ?? new Date()).toISOString(),
  }));
}

export function useDirectory(tripId: string) {
  const { sessionToken } = useParseSession();
  const key = directoryKey(tripId);
  useLiveInvalidation(
    (Parse) => new Parse.Query('TripMember').equalTo('trip', tripPointer(Parse, tripId)),
    sessionToken,
    key,
    [tripId, 'TripMember'],
  );
  return useQuery({
    queryKey: key,
    gcTime: KEPT_GC_TIME,
    queryFn: async (): Promise<MemberCard[]> => {
      const Parse = await loadParse();
      const rows = await new Parse.Query('TripMember')
        .equalTo('trip', tripPointer(Parse, tripId))
        .ascending('displayName')
        .limit(1000)
        .find({ sessionToken });
      return rows.map((m) => ({
        id: m.id!,
        displayName: m.get('displayName') ?? '',
        role: m.get('role'),
        about: m.get('about') ?? null,
        funFacts: m.get('funFacts') ?? {},
        interests: m.get('interests') ?? [],
        contact: m.get('contact') ?? null,
        hasPhoto: Boolean(m.get('avatarInfo')),
      }));
    },
  });
}
