'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ChatReaction, ChatThreadKind, FileInfo } from '@trip-organizer/shared';
import { cloud } from './cloud';
import { loadParse, type Parse } from './client';
import { useLiveInvalidation } from './liveQuery';
import { useParseSession } from './ParseSessionProvider';

/**
 * Trip chat (docs/04-features.md#chat-p3). `chatInbox` says which
 * conversations the member belongs to and what is unread; messages are read
 * with the member's own session, so the ACL decides what comes back (the
 * group chat, and their own line to the organizers, or every line for
 * organizers). One LiveQuery subscription per trip refreshes all of it.
 */
type PObject = InstanceType<Parse['Object']>;

export interface ChatLastMessage {
  id: string;
  authorId: string;
  at: string;
  text?: string;
  /** A voice message's length in seconds. */
  voice?: number;
  deleted?: boolean;
}

/** One conversation the member belongs to. `threadId` is null until its first message. */
export interface ChatLine {
  threadId: string | null;
  kind: ChatThreadKind;
  /** For a line to the organizers: whose line it is. */
  memberId: string | null;
  lastMessageAt: string | null;
  lastMessage: ChatLastMessage | null;
  lastReadAt: string | null;
  unread: number;
}

export interface ChatInbox {
  group: ChatLine;
  /** A member's own line to the organizers; for organizers, every member's line in use. */
  lines: ChatLine[];
  isOrganizer: boolean;
  canWrite: boolean;
  memberCount: number;
}

export interface ChatReply {
  id: string;
  /** Null when the message it answered is gone. */
  authorId: string | null;
  text: string | null;
  /** The length in seconds of a voice message. */
  voice: number | null;
  deleted: boolean;
}

/** What the app knows of a voice message; its sound is loaded when it is played. */
export interface ChatVoice {
  seconds: number;
  peaks: number[];
}

export interface ChatMessage {
  id: string;
  clientId: string;
  authorId: string;
  /** With a voice message, what it says, if its author wrote it. */
  text: string | null;
  voice: ChatVoice | null;
  createdAt: string;
  editedAt: string | null;
  /** Earlier versions of an edited message, oldest first; `at` is when each was written. */
  history: { text: string; at: string }[];
  deletedAt: string | null;
  moderated: boolean;
  pinned: boolean;
  pinnedAt: string | null;
  reactions: Partial<Record<ChatReaction, string[]>>;
  replyTo: ChatReply | null;
}

export const chatKey = (tripId: string) => ['trip', tripId, 'chat'] as const;
export const chatInboxKey = (tripId: string) => [...chatKey(tripId), 'inbox'] as const;
const chatMessagesKey = (tripId: string, threadId: string | null, limit: number) =>
  [...chatKey(tripId), 'messages', threadId, limit] as const;

/** How many messages a conversation shows at first, and how many more each "earlier" adds. */
export const CHAT_PAGE = 60;

const tripPointer = (Parse: Parse, tripId: string) =>
  Parse.Object.extend('Trip').createWithoutData(tripId);

/** Any message the member can see, created, changed or deleted: refresh the chat's queries. */
function useChatLive(tripId: string) {
  const { sessionToken } = useParseSession();
  useLiveInvalidation(
    (Parse) => new Parse.Query('Message').equalTo('trip', tripPointer(Parse, tripId)),
    sessionToken,
    chatKey(tripId),
    [tripId, 'Message'],
  );
}

export function useChatInbox(tripId: string) {
  const { sessionToken } = useParseSession();
  useChatLive(tripId);
  return useQuery({
    queryKey: chatInboxKey(tripId),
    enabled: Boolean(sessionToken),
    queryFn: () => cloud<ChatInbox>('chatInbox', { tripId }, sessionToken),
  });
}

/** Unread messages across every conversation the member belongs to. */
export function chatUnreadTotal(inbox: ChatInbox | undefined): number {
  if (!inbox) return 0;
  return inbox.group.unread + inbox.lines.reduce((n, l) => n + l.unread, 0);
}

function voiceOf(m: PObject): ChatVoice | null {
  const info = m.get('voiceInfo') as FileInfo | undefined;
  return info ? { seconds: info.durationSec ?? 0, peaks: info.peaks ?? [] } : null;
}

function mapMessage(m: PObject): ChatMessage {
  const reply = m.get('replyTo') as PObject | undefined;
  const replyAuthor = reply?.get('authorMember') as PObject | undefined;
  const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : null);
  return {
    id: m.id!,
    clientId: m.get('clientId') ?? '',
    authorId: (m.get('authorMember') as PObject).id!,
    text: m.get('text') ?? null,
    voice: voiceOf(m),
    createdAt: m.createdAt!.toISOString(),
    editedAt: iso(m.get('editedAt')),
    history: (m.get('history') as { text: string; at: string }[] | undefined) ?? [],
    deletedAt: iso(m.get('deletedAt')),
    moderated: Boolean(m.get('moderated')),
    pinned: Boolean(m.get('pinned')),
    pinnedAt: iso(m.get('pinnedAt')),
    reactions: m.get('reactions') ?? {},
    replyTo: reply
      ? {
          id: reply.id!,
          authorId: replyAuthor?.id ?? null,
          text: (reply.get('text') as string | undefined) ?? null,
          voice: voiceOf(reply)?.seconds ?? null,
          // Deleted, or gone with a removed member (the pointer then carries no data).
          deleted: Boolean(reply.get('deletedAt')) || !replyAuthor,
        }
      : null,
  };
}

/** The newest `limit` messages of a thread, oldest first. */
export function useChatMessages(tripId: string, threadId: string | null, limit: number) {
  const { sessionToken } = useParseSession();
  useChatLive(tripId);
  return useQuery({
    queryKey: chatMessagesKey(tripId, threadId, limit),
    enabled: Boolean(sessionToken),
    // Showing earlier messages keeps the ones on screen while the longer list loads.
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<{ messages: ChatMessage[]; more: boolean }> => {
      if (!threadId) return { messages: [], more: false };
      const Parse = await loadParse();
      const rows = await new Parse.Query('Message')
        .equalTo('thread', Parse.Object.extend('Thread').createWithoutData(threadId))
        .include('replyTo')
        .descending('createdAt')
        .limit(limit)
        .find({ sessionToken });
      return { messages: rows.map(mapMessage).reverse(), more: rows.length >= limit };
    },
  });
}

/** The group chat's pinned messages, newest pin first, however far back they were written. */
export function useChatPinned(tripId: string, threadId: string | null) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: [...chatKey(tripId), 'pinned', threadId] as const,
    enabled: Boolean(sessionToken && threadId),
    queryFn: async (): Promise<ChatMessage[]> => {
      const Parse = await loadParse();
      const rows = await new Parse.Query('Message')
        .equalTo('thread', Parse.Object.extend('Thread').createWithoutData(threadId!))
        .equalTo('pinned', true)
        .descending('pinnedAt')
        .limit(20)
        .find({ sessionToken });
      return rows.map(mapMessage);
    },
  });
}

/** A fresh id for a message about to be sent (`clientId`). */
export function newClientId(): string {
  return globalThis.crypto.randomUUID().replaceAll('-', '').slice(0, 20);
}
