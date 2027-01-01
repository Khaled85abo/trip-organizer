import {
  chatInboxInputSchema,
  chatMessageIdInputSchema,
  chatReactions,
  chatThreadKey,
  editChatMessageInputSchema,
  markChatReadInputSchema,
  pickText,
  pinChatMessageInputSchema,
  reactToChatMessageInputSchema,
  sendChatMessageInputSchema,
  tripRoleName,
  type ChatTarget,
  type ChatThreadKind,
  type StoredFile,
  type TranslatableText,
} from '@trip-organizer/shared';
import {
  assertWritable,
  audit,
  firstNameOf,
  mapLimit,
  master,
  organizerUsers,
  requireUser,
  tripAccess,
  type ParseObject,
  type ParseUser,
  type TripAccess,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { claimUpload, deleteStoredFiles, registerFileClass, storedFilesOf } from '../files/files';
import { notify } from '../notify';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Trip chat (docs/04-features.md#chat-p3): the group chat, where everyone on
 * the trip talks, and each member's private line to the organizers. A
 * message carries its thread's ACL, so members read exactly the threads they
 * belong to; every write goes through the functions below.
 *
 * Nobody is notified of ordinary group messages: the Chat item in the menu
 * counts them. A reply tells its addressee in the app. A private line tells
 * the other side (the organizers, or the member) in the app when the
 * conversation turns to them or picks up after 15 quiet minutes, and by email
 * only after such a pause, so a live exchange sends no mail. Emails leave the
 * message itself out.
 *
 * A voice message (docs/plans/in-good-company.md, section 6) carries a
 * recording, and what it says in words if its author adds them. The recording
 * goes when the message is deleted or its author leaves the trip.
 */
const PREVIEW_MAX = 140;
/** How many times one message can be edited; every earlier version is kept. */
export const CHAT_EDITS_MAX = 20;
/** A private line notifies again only after this long without messages. */
export const CHAT_NOTIFY_QUIET_MS = 15 * 60_000;
const DUPLICATE_VALUE = 137;

type Access = TripAccess;

function audienceAcl(
  Parse: ParseSdk,
  tripId: string,
  kind: ChatThreadKind,
  memberUser?: ParseUser,
) {
  const acl = new Parse.ACL();
  if (kind === 'trip') acl.setRoleReadAccess(tripRoleName(tripId, 'members'), true);
  else {
    acl.setRoleReadAccess(tripRoleName(tripId, 'organizers'), true);
    if (memberUser) acl.setReadAccess(memberUser, true);
  }
  return acl;
}

/** Who a message goes to: the group chat, or whose line to the organizers. */
async function resolveTarget(
  Parse: ParseSdk,
  access: Access,
  to: ChatTarget,
): Promise<{ kind: ChatThreadKind; key: string; member?: ParseObject }> {
  if (to.kind === 'trip') return { kind: 'trip', key: chatThreadKey('trip') };
  if (!access.isOrganizer) {
    if (to.memberId && to.memberId !== access.member.id)
      throw forbidden('Members write only on their own line to the organizers.');
    return {
      kind: 'organizers',
      key: chatThreadKey('organizers', access.member.id),
      member: access.member,
    };
  }
  if (!to.memberId) throw invalid('to.memberId: Choose the member to write to');
  const member = await new Parse.Query('TripMember')
    .include('user')
    .get(to.memberId, master)
    .catch(() => null);
  if (!member || (member.get('trip') as ParseObject).id !== access.trip.id)
    throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Member not found.');
  if (['owner', 'co_organizer'].includes(member.get('role') as string))
    throw invalid('to.memberId: Organizers talk to each other in the group chat');
  if (!member.get('user')) throw invalid('to.memberId: This member has no account yet');
  return { kind: 'organizers', key: chatThreadKey('organizers', member.id), member };
}

async function findThread(Parse: ParseSdk, trip: ParseObject, key: string) {
  return new Parse.Query('Thread').equalTo('trip', trip).equalTo('key', key).first(master);
}

/** The thread for a target, made on its first message. Two first messages at once share one. */
async function ensureThread(
  Parse: ParseSdk,
  trip: ParseObject,
  target: { kind: ChatThreadKind; key: string; member?: ParseObject },
) {
  const existing = await findThread(Parse, trip, target.key);
  if (existing) return existing;
  const thread = new Parse.Object('Thread');
  thread.set({ trip, kind: target.kind, key: target.key });
  if (target.member) thread.set('member', target.member);
  thread.setACL(
    audienceAcl(Parse, trip.id!, target.kind, target.member?.get('user') as ParseUser | undefined),
  );
  try {
    return await thread.save(null, master);
  } catch (err) {
    if ((err as { code?: number }).code !== DUPLICATE_VALUE) throw err;
    const raced = await findThread(Parse, trip, target.key);
    if (!raced) throw err;
    return raced;
  }
}

/** Whether the caller belongs to a thread: everyone to the group chat, organizers and its member to a line. */
function canRead(access: Access, thread: ParseObject): boolean {
  if (thread.get('kind') === 'trip') return true;
  return (
    access.isOrganizer || (thread.get('member') as ParseObject | undefined)?.id === access.member.id
  );
}

async function threadAccess(Parse: ParseSdk, threadId: string, user: ParseUser) {
  const notFound = () => new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Thread not found.');
  const thread = await new Parse.Query('Thread').get(threadId, master).catch(() => null);
  if (!thread) throw notFound();
  const access = await tripAccess(Parse, (thread.get('trip') as ParseObject).id!, user);
  if (!canRead(access, thread)) throw notFound();
  return { ...access, thread };
}

async function messageAccess(Parse: ParseSdk, messageId: string, user: ParseUser) {
  const notFound = () => new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Message not found.');
  const message = await new Parse.Query('Message')
    .include('thread')
    .get(messageId, master)
    .catch(() => null);
  const thread = message?.get('thread') as ParseObject | undefined;
  if (!message || !thread?.get('trip')) throw notFound();
  const access = await tripAccess(Parse, (thread.get('trip') as ParseObject).id!, user);
  if (!canRead(access, thread)) throw notFound();
  return { ...access, thread, message };
}

const isAuthor = (message: ParseObject, member: ParseObject) =>
  (message.get('authorMember') as ParseObject).id === member.id;

/** Keeps the thread's newest message (for the inbox) in step after a send, edit or delete. */
export async function refreshThreadSummary(Parse: ParseSdk, thread: ParseObject) {
  const latest = await new Parse.Query('Message')
    .equalTo('thread', thread)
    .descending('createdAt')
    .first(master);
  if (latest) {
    const text = latest.get('text') as string | undefined;
    const voice = latest.get('voice') as StoredFile | undefined;
    thread.set('lastMessageAt', latest.createdAt);
    thread.set('lastMessage', {
      id: latest.id,
      authorId: (latest.get('authorMember') as ParseObject).id,
      at: latest.createdAt!.toISOString(),
      ...(text ? { text: text.slice(0, PREVIEW_MAX) } : {}),
      ...(voice ? { voice: voice.durationSec ?? 0 } : {}),
      ...(text || voice ? {} : { deleted: true }),
    });
  } else {
    thread.unset('lastMessageAt');
    thread.unset('lastMessage');
  }
  await thread.save(null, master);
}

/** A message's ACL: its thread's audience. */
const aclOf = (Parse: ParseSdk, thread: ParseObject) =>
  new Parse.ACL(thread.getACL()!.toJSON() as ConstructorParameters<ParseSdk['ACL']>[0]);

async function notifyAfterSend(
  Parse: ParseSdk,
  deps: CloudDeps,
  access: Access,
  thread: ParseObject,
  message: ParseObject,
  /** The thread's newest message before this one. */
  previous: { authorId: string; at: string } | undefined,
  replyTo: ParseObject | null,
) {
  const name = firstNameOf(access.member);
  const tripId = access.trip.id!;
  const title = access.trip.get('title') as TranslatableText;

  if (thread.get('kind') === 'organizers') {
    const lineMember = thread.get('member') as ParseObject;
    const fromMember = lineMember.id === access.member.id;
    // In the app when the conversation turns to the other side or picks up after a pause;
    // by email only after a pause. A live exchange sends nothing more.
    const quiet =
      !previous || message.createdAt!.getTime() - Date.parse(previous.at) >= CHAT_NOTIFY_QUIET_MS;
    const turned = !previous || (previous.authorId === lineMember.id) !== fromMember;
    if (!quiet && !turned) return;
    const users = fromMember
      ? (await organizerUsers(Parse, access.trip)).filter(
          (u) => u.id !== access.member.get('user')?.id,
        )
      : [
          (
            await new Parse.Query('TripMember')
              .include('user')
              .get(lineMember.id!, master)
              .catch(() => null)
          )?.get('user') as ParseUser | undefined,
        ];
    await notify(Parse, deps, {
      users,
      trip: access.trip,
      kind: 'chat_private',
      payload: {
        name,
        tripId,
        memberId: lineMember.id,
        side: fromMember ? 'organizers' : 'member',
      },
      ...(quiet
        ? {
            email: {
              kind: fromMember ? ('chatToOrganizers' as const) : ('chatFromOrganizers' as const),
              path: fromMember
                ? `/trips/${tripId}/chat/organizers/${lineMember.id}`
                : `/trips/${tripId}/chat/organizers`,
              params: (locale) => ({ trip: pickText(title, locale), name }),
            },
          }
        : {}),
    });
    return;
  }

  // The group chat: a reply tells the one it answers, in the app.
  if (replyTo && !isAuthor(replyTo, access.member)) {
    const author = await new Parse.Query('TripMember')
      .include('user')
      .get((replyTo.get('authorMember') as ParseObject).id!, master)
      .catch(() => null);
    if (author)
      await notify(Parse, deps, {
        users: [author.get('user') as ParseUser | undefined],
        trip: access.trip,
        kind: 'chat_reply',
        payload: { name, tripId, messageId: message.id },
      });
  }
}

/**
 * Deletes what a member wrote and their own line to the organizers, takes
 * their reactions off others' messages, and forgets how far they read
 * (docs/plans/security-review.md, S7: removing a member deletes everything
 * that is theirs on the trip).
 */
export async function purgeMemberChat(
  Parse: ParseSdk,
  deps: CloudDeps,
  trip: ParseObject,
  member: ParseObject,
) {
  /** Deletes messages with the recordings of the voice messages among them. */
  const destroy = async (messages: ParseObject[]) => {
    if (!messages.length) return;
    await deleteStoredFiles(
      deps,
      messages.flatMap((m) => storedFilesOf(m, 'voice')),
    );
    await Parse.Object.destroyAll(messages, master);
  };
  const all = (query: InstanceType<ParseSdk['Query']>) => query.limit(10_000).find(master);
  const touched = new Map<string, ParseObject>();

  const line = await findThread(Parse, trip, chatThreadKey('organizers', member.id));
  if (line) {
    const inLine = await all(new Parse.Query('Message').equalTo('thread', line));
    await destroy(inLine);
    const reads = await all(new Parse.Query('ChatRead').equalTo('thread', line));
    if (reads.length) await Parse.Object.destroyAll(reads, master);
    await line.destroy(master);
  }

  const written = await all(
    new Parse.Query('Message')
      .equalTo('trip', trip)
      .equalTo('authorMember', member)
      .include('thread'),
  );
  for (const m of written) {
    const thread = m.get('thread') as ParseObject | undefined;
    if (thread?.id) touched.set(thread.id, thread);
  }
  await destroy(written);

  for (const reaction of chatReactions) {
    const reacted = await all(
      new Parse.Query('Message').equalTo('trip', trip).equalTo(`reactions.${reaction}`, member.id),
    );
    for (const m of reacted) m.remove(`reactions.${reaction}`, member.id);
    if (reacted.length) await Parse.Object.saveAll(reacted, master);
  }

  const pinned = await all(
    new Parse.Query('Message').equalTo('trip', trip).equalTo('pinnedBy', member),
  );
  for (const m of pinned) m.unset('pinnedBy');
  if (pinned.length) await Parse.Object.saveAll(pinned, master);

  const reads = await all(new Parse.Query('ChatRead').equalTo('tripMember', member));
  if (reads.length) await Parse.Object.destroyAll(reads, master);

  for (const thread of touched.values()) await refreshThreadSummary(Parse, thread);
}

export function registerChat(Parse: ParseSdk, deps: CloudDeps) {
  registerFileClass('Message', 'voice');

  Parse.Cloud.define('sendChatMessage', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(sendChatMessageInputSchema, request.params);
    const access = await tripAccess(Parse, input.tripId, user);
    assertWritable(access.trip);
    const target = await resolveTarget(Parse, access, input.to);
    const thread = await ensureThread(Parse, access.trip, target);

    const sameClientId = () =>
      new Parse.Query('Message')
        .equalTo('thread', thread)
        .equalTo('authorMember', access.member)
        .equalTo('clientId', input.clientId)
        .first(master);
    const result = (m: ParseObject) => ({
      messageId: m.id,
      threadId: thread.id,
      createdAt: m.createdAt!.toISOString(),
    });
    const repeat = await sameClientId();
    if (repeat) return result(repeat);

    let replyTo: ParseObject | null = null;
    if (input.replyToId) {
      replyTo = await new Parse.Query('Message').get(input.replyToId, master).catch(() => null);
      if (
        !replyTo ||
        (replyTo.get('thread') as ParseObject).id !== thread.id ||
        replyTo.get('deletedAt')
      )
        throw invalid('replyToId: That message is not in this chat');
    }

    let voice: StoredFile | undefined;
    if (input.voiceId) {
      try {
        voice = await claimUpload(Parse, {
          uploadId: input.voiceId,
          user,
          tripId: access.trip.id!,
          purposes: ['voice'],
          claimedBy: { className: 'Message' },
        });
      } catch (err) {
        // A retry racing the first try, which has the recording already.
        const raced = await sameClientId();
        if (!raced) throw err;
        return result(raced);
      }
    }

    const previous = thread.get('lastMessage') as { authorId: string; at: string } | undefined;
    const message = new Parse.Object('Message');
    message.set({
      trip: access.trip,
      thread,
      authorMember: access.member,
      ...(input.text ? { text: input.text } : {}),
      ...(voice ? { voice } : {}),
      clientId: input.clientId,
      ...(replyTo ? { replyTo } : {}),
    });
    message.setACL(aclOf(Parse, thread));
    try {
      await message.save(null, master);
    } catch (err) {
      // Nothing will ever point at this recording.
      await deleteStoredFiles(deps, [voice]);
      // The same message twice at once (a retry racing the first try): one is kept.
      if ((err as { code?: number }).code !== DUPLICATE_VALUE) throw err;
      const raced = await sameClientId();
      if (!raced) throw err;
      return result(raced);
    }
    await refreshThreadSummary(Parse, thread);
    await notifyAfterSend(Parse, deps, access, thread, message, previous, replyTo);
    return result(message);
  });

  /**
   * Its author edits a message; the replaced text stays visible as an earlier
   * version. A voice message can be given its words later, or better ones;
   * the recording itself stays as it was sent.
   */
  Parse.Cloud.define('editChatMessage', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(editChatMessageInputSchema, request.params);
    const { message, member, trip, thread } = await messageAccess(Parse, input.messageId, user);
    assertWritable(trip);
    if (!isAuthor(message, member)) throw forbidden('Only its author can edit a message.');
    if (message.get('deletedAt')) throw invalid('messageId: This message was deleted');
    const before = message.get('text') as string | undefined;
    if (before === input.text) return { edited: false };
    const history = (message.get('history') as unknown[] | undefined) ?? [];
    if (history.length >= CHAT_EDITS_MAX) throw invalid('TOO_MANY_EDITS');
    // The version being replaced stays readable to everyone in the thread.
    // The first words of a voice message replace nothing.
    const writtenAt = (message.get('editedAt') as Date | undefined) ?? message.createdAt!;
    if (before) message.add('history', { text: before, at: writtenAt.toISOString() });
    message.set('text', input.text);
    message.set('editedAt', new Date());
    await message.save(null, master);
    if ((thread.get('lastMessage') as { id?: string } | undefined)?.id === message.id)
      await refreshThreadSummary(Parse, thread);
    return { edited: true };
  });

  /**
   * Deletes a message: its author may, and organizers may remove anyone's
   * (logged). The message keeps its place, without text, recording, earlier
   * versions, reactions or pin.
   * Still allowed on an archived trip: what someone wrote stays theirs.
   */
  Parse.Cloud.define('deleteChatMessage', async (request) => {
    const user = requireUser(Parse, request.user);
    const { messageId } = parseInput(chatMessageIdInputSchema, request.params);
    const { message, member, trip, thread, isOrganizer } = await messageAccess(
      Parse,
      messageId,
      user,
    );
    const own = isAuthor(message, member);
    if (!own && !isOrganizer) throw forbidden('Only its author or an organizer can delete it.');
    if (message.get('deletedAt')) return { deleted: true };
    const recordings = storedFilesOf(message, 'voice');
    for (const field of [
      'text',
      'voice',
      'history',
      'reactions',
      'pinned',
      'pinnedAt',
      'pinnedBy',
      'editedAt',
    ])
      message.unset(field);
    message.set('deletedAt', new Date());
    if (!own) message.set('moderated', true);
    await message.save(null, master);
    await deleteStoredFiles(deps, recordings);
    if (!own)
      await audit(Parse, {
        trip,
        actorType: 'user',
        actor: user.id,
        action: 'chat.message_removed',
        target: message.id,
      });
    if ((thread.get('lastMessage') as { id?: string } | undefined)?.id === message.id)
      await refreshThreadSummary(Parse, thread);
    return { deleted: true };
  });

  Parse.Cloud.define('reactToChatMessage', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(reactToChatMessageInputSchema, request.params);
    const { message, member, trip } = await messageAccess(Parse, input.messageId, user);
    assertWritable(trip);
    if (message.get('deletedAt')) throw invalid('messageId: This message was deleted');
    // One atomic update of the reaction's list, so reactions at the same moment all count.
    const key = `reactions.${input.reaction}`;
    if (input.on) message.addUnique(key, member.id);
    else message.remove(key, member.id);
    await message.save(null, master);
    return { on: input.on };
  });

  /** Organizers pin messages in the group chat; everyone sees them at the top. */
  Parse.Cloud.define('pinChatMessage', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(pinChatMessageInputSchema, request.params);
    const { message, member, trip, thread, isOrganizer } = await messageAccess(
      Parse,
      input.messageId,
      user,
    );
    if (!isOrganizer) throw forbidden('Only organizers can pin messages.');
    if (thread.get('kind') !== 'trip') throw invalid('messageId: Pin messages in the group chat');
    assertWritable(trip);
    if (message.get('deletedAt')) throw invalid('messageId: This message was deleted');
    if (input.pinned) {
      message.set({ pinned: true, pinnedAt: new Date(), pinnedBy: member });
    } else {
      for (const field of ['pinned', 'pinnedAt', 'pinnedBy']) message.unset(field);
    }
    await message.save(null, master);
    return { pinned: input.pinned };
  });

  /** How far the member has read a thread. Only ever moves forward, and never past now. */
  Parse.Cloud.define('markChatRead', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(markChatReadInputSchema, request.params);
    const { thread, member, trip } = await threadAccess(Parse, input.threadId, user);
    const upTo = new Date(Math.min(Date.parse(input.upTo), Date.now()));
    const read =
      (await new Parse.Query('ChatRead')
        .equalTo('thread', thread)
        .equalTo('tripMember', member)
        .first(master)) ?? new Parse.Object('ChatRead');
    const before = read.get('lastReadAt') as Date | undefined;
    if (before && before >= upTo) return { lastReadAt: before.toISOString() };
    read.set({ trip, thread, tripMember: member, lastReadAt: upTo });
    read.setACL(new Parse.ACL());
    try {
      await read.save(null, master);
    } catch (err) {
      // Two tabs marking at once: the other one already wrote it.
      if ((err as { code?: number }).code !== DUPLICATE_VALUE) throw err;
    }
    return { lastReadAt: upTo.toISOString() };
  });

  /**
   * The conversations the caller belongs to, with what is unread: the group
   * chat; for a member, their line to the organizers; for organizers, every
   * member's line that has messages, newest first.
   */
  Parse.Cloud.define('chatInbox', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(chatInboxInputSchema, request.params);
    const access = await tripAccess(Parse, tripId, user);
    const { trip, member, isOrganizer } = access;

    const group = await findThread(Parse, trip, chatThreadKey('trip'));
    const lines = isOrganizer
      ? await new Parse.Query('Thread')
          .equalTo('trip', trip)
          .equalTo('kind', 'organizers')
          .exists('lastMessageAt')
          .descending('lastMessageAt')
          .limit(1000)
          .find(master)
      : [await findThread(Parse, trip, chatThreadKey('organizers', member.id))].filter(
          (t): t is ParseObject => Boolean(t),
        );
    const threads = [group, ...lines].filter((t): t is ParseObject => Boolean(t));

    const reads = threads.length
      ? await new Parse.Query('ChatRead')
          .equalTo('tripMember', member)
          .containedIn('thread', threads)
          .limit(1000)
          .find(master)
      : [];
    const readAt = new Map(
      reads.map((r) => [(r.get('thread') as ParseObject).id!, r.get('lastReadAt') as Date]),
    );

    const describe = async (thread: ParseObject) => {
      const lastReadAt = readAt.get(thread.id!);
      const lastMessageAt = thread.get('lastMessageAt') as Date | undefined;
      const unreadQuery = new Parse.Query('Message')
        .equalTo('thread', thread)
        .notEqualTo('authorMember', member)
        .doesNotExist('deletedAt');
      if (lastReadAt) unreadQuery.greaterThan('createdAt', lastReadAt);
      // Read since its last message: nothing to count (most lines, most of the time).
      const caughtUp = !lastMessageAt || (lastReadAt && lastMessageAt <= lastReadAt);
      return {
        threadId: thread.id!,
        kind: thread.get('kind') as ChatThreadKind,
        memberId: (thread.get('member') as ParseObject | undefined)?.id ?? null,
        lastMessageAt: (thread.get('lastMessageAt') as Date | undefined)?.toISOString() ?? null,
        lastMessage: (thread.get('lastMessage') as Record<string, unknown> | undefined) ?? null,
        lastReadAt: lastReadAt?.toISOString() ?? null,
        unread: caughtUp ? 0 : await unreadQuery.count(master),
      };
    };
    const empty = (kind: ChatThreadKind, memberId: string | null) => ({
      threadId: null,
      kind,
      memberId,
      lastMessageAt: null,
      lastMessage: null,
      lastReadAt: null,
      unread: 0,
    });

    // Up to a thousand lines for organizers: a few counts at a time, not all at once (S40).
    const described = await mapLimit(threads, 8, describe);
    const groupItem = group ? described[0]! : empty('trip', null);
    const lineItems = described.slice(group ? 1 : 0);
    return {
      group: groupItem,
      // A member always has their line, written in or not; organizers see the lines in use.
      lines: isOrganizer ? lineItems : [lineItems[0] ?? empty('organizers', member.id!)],
      isOrganizer,
      canWrite: trip.get('status') !== 'archived',
      memberCount: await new Parse.Query('TripMember').equalTo('trip', trip).count(master),
    };
  });
}
