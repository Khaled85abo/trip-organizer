import { clp } from './clp';
import { pointer, readOnly } from './fields';
import type { SchemaModule } from './modules';

/**
 * Chat (docs/04-features.md#chat-p3, docs/07-data-model.md#communication).
 * Polls and feedback join this file when they are built.
 *
 * `Thread`: one conversation. `trip` is the group chat (ACL: the trip's
 * members role); `organizers` is one member's private line to the organizers
 * (ACL: the organizers role and that member). Master only: the app learns
 * about threads from `chatInbox`, which also counts what is unread.
 *
 * `Message`: what someone wrote, with the thread's ACL, so a member reads the
 * messages of exactly the threads they belong to, through queries and
 * LiveQuery. Written only by Cloud functions. An edited message keeps its
 * earlier versions for everyone to see; a deleted one keeps its place
 * without its text, voice or history.
 *
 * `ChatRead` (master only): how far each member has read each thread.
 */
export const communicationSchema: SchemaModule = {
  definitions: [
    {
      className: 'Thread',
      fields: {
        trip: pointer('Trip', true),
        kind: { type: 'String', required: true },
        /** `trip`, or `organizers:<TripMember id>`: unique per trip. */
        key: { type: 'String', required: true },
        /** For an `organizers` line: the member it belongs to. */
        member: pointer('TripMember'),
        lastMessageAt: { type: 'Date' },
        /** `{ id, authorId, text (shortened), voice (seconds), at }` of the newest message, for the inbox. */
        lastMessage: { type: 'Object' },
      },
      indexes: { member_1: { _p_member: 1 } },
      classLevelPermissions: clp({}),
    },
    {
      className: 'Message',
      fields: {
        trip: pointer('Trip', true),
        thread: pointer('Thread', true),
        authorMember: pointer('TripMember', true),
        /** Unset once the message is deleted. With a voice message, what it says, if its author wrote it. */
        text: { type: 'String' },
        /** A voice message (docs/plans/in-good-company.md, section 6); its sound and shape. */
        voice: { type: 'Object' },
        voiceInfo: { type: 'Object' },
        replyTo: pointer('Message'),
        /** `{ like: [TripMember ids], love: […], … }` (chatReactions). */
        reactions: { type: 'Object' },
        pinned: { type: 'Boolean' },
        pinnedAt: { type: 'Date' },
        pinnedBy: pointer('TripMember'),
        editedAt: { type: 'Date' },
        /**
         * The earlier versions of an edited message, oldest first: `{ text, at }`,
         * `at` being when that version was written. Everyone who reads the
         * message can see them; deleting the message clears them.
         */
        history: { type: 'Array' },
        deletedAt: { type: 'Date' },
        /** Deleted by an organizer rather than by its author. */
        moderated: { type: 'Boolean' },
        /** The app's id for the message, so a retry never posts it twice. */
        clientId: { type: 'String', required: true },
      },
      indexes: { trip_1: { _p_trip: 1 }, author_1: { _p_authorMember: 1 } },
      // Where the sound is stored stays on the server; members read `voiceInfo`.
      classLevelPermissions: { ...readOnly, protectedFields: { '*': ['voice'] } },
    },
    {
      className: 'ChatRead',
      fields: {
        trip: pointer('Trip', true),
        thread: pointer('Thread', true),
        tripMember: pointer('TripMember', true),
        lastReadAt: { type: 'Date', required: true },
      },
      indexes: { trip_1: { _p_trip: 1 }, tripMember_1: { _p_tripMember: 1 } },
      classLevelPermissions: clp({}),
    },
  ],
  readable: ['Message'],
  live: ['Message'],
  unique: [
    { collection: 'Thread', keys: { _p_trip: 1, key: 1 }, name: 'unique_key' },
    {
      collection: 'Message',
      keys: { _p_thread: 1, _p_authorMember: 1, clientId: 1 },
      name: 'unique_client_id',
    },
    { collection: 'ChatRead', keys: { _p_thread: 1, _p_tripMember: 1 }, name: 'unique_reader' },
  ],
};
