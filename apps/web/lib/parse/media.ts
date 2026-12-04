'use client';

import { useQuery } from '@tanstack/react-query';
import type {
  DocumentKind,
  FunFactPrompt,
  StoredFile,
  TripMemberRole,
} from '@trip-organizer/shared';
import { loadParse, type Parse } from './client';
import { useLiveInvalidation } from './liveQuery';
import { useParseSession } from './ParseSessionProvider';

/**
 * Photos, documents and who's-who cards of a trip, read with the member's own
 * session: ACLs decide what comes back (hidden photos only for organizers and
 * the uploader, personal documents only for their owner and the organizers).
 * Writes go through Cloud functions. LiveQuery keeps each list current.
 */
type PObject = InstanceType<Parse['Object']>;
const id = (p: unknown) => (p as PObject | undefined)?.id ?? null;
const tripPointer = (Parse: Parse, tripId: string) =>
  Parse.Object.extend('Trip').createWithoutData(tripId);

type FileMeta = Pick<StoredFile, 'width' | 'height' | 'dominant' | 'contentType' | 'name' | 'size'>;
const fileMeta = (file: StoredFile | undefined): FileMeta | null =>
  file
    ? {
        contentType: file.contentType,
        size: file.size,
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
  file: FileMeta | null;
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
  contact: { email?: string; phone?: string } | null;
  hasPhoto: boolean;
}

export const photosKey = (tripId: string) => ['trip', tripId, 'photos'] as const;
export const documentsKey = (tripId: string) => ['trip', tripId, 'documents'] as const;
export const directoryKey = (tripId: string) => ['trip', tripId, 'directory'] as const;

export function usePhotos(tripId: string) {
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
        .limit(1000)
        .find({ sessionToken });
      return rows.map((p) => ({
        id: p.id!,
        uploaderId: id(p.get('uploader')),
        activityId: id(p.get('activity')),
        caption: p.get('caption') ?? null,
        hidden: Boolean(p.get('hidden')),
        createdAt: (p.createdAt ?? new Date()).toISOString(),
        file: fileMeta(p.get('file')),
      }));
    },
  });
}

export function useDocuments(tripId: string) {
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
    queryFn: async (): Promise<DocumentItem[]> => {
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
        file: fileMeta(d.get('file')),
        updatedAt: (d.updatedAt ?? new Date()).toISOString(),
      }));
    },
  });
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
        contact: m.get('contact') ?? null,
        hasPhoto: Boolean(m.get('avatarImage')),
      }));
    },
  });
}
