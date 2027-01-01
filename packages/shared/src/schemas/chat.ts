import { z } from 'zod';
import { BIDI_CONTROLS } from './common';
import { localIdSchema, objectIdSchema } from './ids';

/**
 * Trip chat (docs/04-features.md#chat-p3). Two kinds of conversation:
 *
 * - `trip`: the group chat, everyone on the trip (organizers, group guides,
 *   members).
 * - `organizers`: one member's private line to the organizers (the owner and
 *   co-organizers). Only that member and the organizers read it; organizers
 *   see every member's line in an inbox and can start one with any member.
 *
 * Activity, pod, announcement and partner threads follow later on the same
 * classes.
 */
export const chatThreadKinds = ['trip', 'organizers'] as const;
export type ChatThreadKind = (typeof chatThreadKinds)[number];

/** A thread's unique key within its trip: `trip`, or `organizers:<TripMember id>`. */
export function chatThreadKey(kind: ChatThreadKind, memberId?: string): string {
  if (kind === 'trip') return 'trip';
  if (!memberId || !/^[A-Za-z0-9]{1,32}$/.test(memberId)) throw new Error('Invalid member id');
  return `organizers:${memberId}`;
}

/** The reactions a message can get, stored by name (emoji make poor database keys). */
export const chatReactions = ['like', 'love', 'laugh', 'wow', 'party', 'thanks'] as const;
export type ChatReaction = (typeof chatReactions)[number];
export const chatReactionEmoji: Record<ChatReaction, string> = {
  like: '👍',
  love: '❤️',
  laugh: '😂',
  wow: '😮',
  party: '🎉',
  thanks: '🙏',
};

export const CHAT_MESSAGE_MAX = 2000;

/**
 * A message's text: line endings unified, control characters dropped (tabs
 * and new lines stay), at most two empty lines in a row, trimmed.
 */
export function normalizeChatText(text: string): string {
  return (
    text
      .replace(/\r\n?/g, '\n')
      // eslint-disable-next-line no-control-regex -- removing control characters is the point
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      // Text-direction controls, which can disguise where a link goes (S47).
      .replace(BIDI_CONTROLS, '')
      .replace(/\n{4,}/g, '\n\n\n')
      .trim()
  );
}

export const chatTextSchema = z
  .string()
  .max(CHAT_MESSAGE_MAX * 2)
  .transform(normalizeChatText)
  .pipe(z.string().min(1, 'Write a message').max(CHAT_MESSAGE_MAX));

/** Which conversation: the group chat, or a member's line to the organizers. */
export const chatTargetSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('trip') }),
  z.strictObject({
    kind: z.literal('organizers'),
    /** Organizers name the member; a member writing to the organizers leaves it out. */
    memberId: objectIdSchema.optional(),
  }),
]);
export type ChatTarget = z.infer<typeof chatTargetSchema>;

export const sendChatMessageInputSchema = z
  .strictObject({
    tripId: objectIdSchema,
    to: chatTargetSchema,
    /** With a voice message, what it says in words, for those who cannot listen. */
    text: chatTextSchema.optional(),
    /** The upload (`purpose: voice`) of a voice message. */
    voiceId: objectIdSchema.optional(),
    replyToId: objectIdSchema.optional(),
    /** Made by the app per message, so a retry on a poor connection never posts twice. */
    clientId: localIdSchema,
  })
  .refine((input) => input.text || input.voiceId, {
    path: ['text'],
    message: 'Write a message',
  });
export type SendChatMessageInput = z.input<typeof sendChatMessageInputSchema>;

export const editChatMessageInputSchema = z.strictObject({
  messageId: objectIdSchema,
  text: chatTextSchema,
});

export const chatMessageIdInputSchema = z.strictObject({ messageId: objectIdSchema });

export const reactToChatMessageInputSchema = z.strictObject({
  messageId: objectIdSchema,
  reaction: z.enum(chatReactions),
  /** Explicit, so a repeated tap on a slow connection cannot flip it back. */
  on: z.boolean(),
});

export const pinChatMessageInputSchema = z.strictObject({
  messageId: objectIdSchema,
  pinned: z.boolean(),
});

export const markChatReadInputSchema = z.strictObject({
  threadId: objectIdSchema,
  /** When the newest message the member has seen was written. */
  upTo: z.iso.datetime({ offset: true }),
});

export const chatInboxInputSchema = z.strictObject({ tripId: objectIdSchema });
