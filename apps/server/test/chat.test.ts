import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sampleTrip, startTestServer, where, type TestServer, type TestUser } from './harness';

/**
 * Trip chat (docs/04-features.md#chat-p3): the group chat, each member's
 * private line to the organizers, and who reads, writes, edits, deletes,
 * reacts, pins and hears about what.
 */
let t: TestServer;
let owner: TestUser;
let carl: TestUser; // co-organizer
let guide: TestUser; // group guide (helper)
let anna: TestUser;
let mika: TestUser;
let outsider: TestUser;
let tripId: string;
let ownerRow: string;
let carlRow: string;
let annaRow: string;
let mikaRow: string;

let n = 0;
const send = (user: TestUser, to: Record<string, unknown>, text: string, extra = {}) =>
  t.ok<{ messageId: string; threadId: string; createdAt: string }>(
    'sendChatMessage',
    { tripId, to, text, clientId: `c${++n}`, ...extra },
    user.session,
  );
const group = { kind: 'trip' };
const toOrganizers = { kind: 'organizers' };
const canRead = async (user: TestUser, messageId: string) =>
  (await t.api('GET', `/classes/Message/${messageId}`, { session: user.session })).status === 200;
const message = async (id: string) =>
  (await t.api('GET', `/classes/Message/${id}`, { master: true })).body;
const inbox = (user: TestUser) => t.ok('chatInbox', { tripId }, user.session);
const notifications = async (user: TestUser, kind: string) =>
  (
    await t.api('GET', `/classes/Notification${where({ kind })}`, {
      session: user.session,
    })
  ).body.results as { payload: Record<string, unknown> }[];

beforeAll(async () => {
  t = await startTestServer();
  [owner, carl, guide, anna, mika, outsider] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('carl'),
    t.signIn('gustav'),
    t.signIn('anna'),
    t.signIn('mika'),
    t.signIn('otto'),
  ]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  carlRow = await t.join(tripId, owner, carl, 'co_organizer');
  await t.join(tripId, owner, guide, 'helper');
  annaRow = await t.join(tripId, owner, anna);
  mikaRow = await t.join(tripId, owner, mika);
  ownerRow = (
    await t.api('GET', `/classes/TripMember${where({ role: 'owner' })}`, {
      session: owner.session,
    })
  ).body.results[0].objectId;
});
afterAll(async () => t?.close());

describe('group chat', () => {
  it('everyone on the trip reads it, nobody else', async () => {
    const { messageId } = await send(anna, group, 'Hello everyone!');
    for (const user of [owner, carl, guide, anna, mika])
      expect(await canRead(user, messageId)).toBe(true);
    expect(await canRead(outsider, messageId)).toBe(false);
    const refused = await t.call(
      'sendChatMessage',
      { tripId, to: group, text: 'Hi', clientId: 'x1' },
      outsider.session,
    );
    expect(refused.code).toBe(101);
  });

  it('posts a retried message once', async () => {
    const params = { tripId, to: group, text: 'Only once', clientId: 'same-id' };
    const [a, b] = await Promise.all([
      t.ok('sendChatMessage', params, mika.session),
      t.ok('sendChatMessage', params, mika.session),
    ]);
    expect(a.messageId).toBe(b.messageId);
    const rows = await t.api('GET', `/classes/Message${where({ clientId: 'same-id' })}`, {
      master: true,
    });
    expect(rows.body.results).toHaveLength(1);
  });

  it('counts reactions given at the same moment, and takes them back', async () => {
    const { messageId } = await send(owner, group, 'Bus leaves at 9');
    await Promise.all(
      [anna, mika, guide, carl].map((u) =>
        t.ok('reactToChatMessage', { messageId, reaction: 'like', on: true }, u.session),
      ),
    );
    expect((await message(messageId)).reactions.like).toHaveLength(4);
    await t.ok('reactToChatMessage', { messageId, reaction: 'like', on: false }, anna.session);
    await t.ok('reactToChatMessage', { messageId, reaction: 'like', on: false }, anna.session);
    expect((await message(messageId)).reactions.like).not.toContain(annaRow);
    expect((await message(messageId)).reactions.like).toHaveLength(3);
  });

  it('tells the author of a message when someone replies to it', async () => {
    const { messageId } = await send(anna, group, 'Anyone up for a swim?');
    await send(mika, group, 'Me!', { replyToId: messageId });
    const told = await notifications(anna, 'chat_reply');
    expect(told.at(-1)?.payload).toMatchObject({ name: 'Mika', tripId });
    // Answering yourself tells nobody.
    await send(anna, group, 'At 15:00', { replyToId: messageId });
    expect(await notifications(anna, 'chat_reply')).toHaveLength(told.length);
  });

  it('lets only the author edit, and the author or an organizer delete', async () => {
    const { messageId } = await send(anna, group, 'Lunch at 12');
    expect((await t.call('editChatMessage', { messageId, text: 'x' }, mika.session)).code).toBe(
      119,
    );
    await t.ok('editChatMessage', { messageId, text: 'Lunch at 12:30' }, anna.session);
    const edited = await message(messageId);
    expect(edited.text).toBe('Lunch at 12:30');
    expect(edited.editedAt).toBeTruthy();

    // The earlier version stays, and the other members can read it.
    await t.ok('editChatMessage', { messageId, text: 'Lunch at 13' }, anna.session);
    const seen = await t.api('GET', `/classes/Message/${messageId}`, { session: mika.session });
    expect(seen.body.text).toBe('Lunch at 13');
    expect(seen.body.history.map((v: { text: string }) => v.text)).toEqual([
      'Lunch at 12',
      'Lunch at 12:30',
    ]);
    expect(Date.parse(seen.body.history[0].at)).toBe(Date.parse(seen.body.createdAt));
    expect(seen.body.history[1].at).toBe(edited.editedAt.iso);

    expect((await t.call('deleteChatMessage', { messageId }, mika.session)).code).toBe(119);
    expect((await t.call('deleteChatMessage', { messageId }, guide.session)).code).toBe(119);
    await t.ok('deleteChatMessage', { messageId }, anna.session);
    const deleted = await message(messageId);
    expect(deleted.text).toBeUndefined();
    expect(deleted.history).toBeUndefined();
    expect(deleted.deletedAt).toBeTruthy();
    expect(deleted.moderated).toBeUndefined();
    const react = await t.call(
      'reactToChatMessage',
      { messageId, reaction: 'love', on: true },
      mika.session,
    );
    expect(react.code).toBe(142);
  });

  it('organizers remove anyone’s message (logged) and pin; members do not pin', async () => {
    const { messageId } = await send(mika, group, 'Something rude');
    await t.ok('deleteChatMessage', { messageId }, carl.session);
    expect((await message(messageId)).moderated).toBe(true);
    const logged = await t.api(
      'GET',
      `/classes/AuditLog${where({ action: 'chat.message_removed', target: messageId })}`,
      { master: true },
    );
    expect(logged.body.results).toHaveLength(1);

    const { messageId: pinMe } = await send(owner, group, 'Meet at the pier, 08:45');
    expect(
      (await t.call('pinChatMessage', { messageId: pinMe, pinned: true }, anna.session)).code,
    ).toBe(119);
    await t.ok('pinChatMessage', { messageId: pinMe, pinned: true }, carl.session);
    expect(await message(pinMe)).toMatchObject({ pinned: true });
  });
});

describe('a member’s line to the organizers', () => {
  it('only that member and the organizers read it', async () => {
    const { messageId } = await send(anna, toOrganizers, 'I lost my ticket');
    for (const user of [anna, owner, carl]) expect(await canRead(user, messageId)).toBe(true);
    for (const user of [mika, guide, outsider]) expect(await canRead(user, messageId)).toBe(false);
  });

  it('members write only on their own line; organizers name the member', async () => {
    const other = await t.call(
      'sendChatMessage',
      { tripId, to: { kind: 'organizers', memberId: mikaRow }, text: 'Hi', clientId: 'y1' },
      anna.session,
    );
    expect(other.code).toBe(119);
    const unnamed = await t.call(
      'sendChatMessage',
      { tripId, to: toOrganizers, text: 'Hi', clientId: 'y2' },
      owner.session,
    );
    expect(unnamed.code).toBe(142);
    const organizer = await t.call(
      'sendChatMessage',
      { tripId, to: { kind: 'organizers', memberId: carlRow }, text: 'Hi', clientId: 'y3' },
      owner.session,
    );
    expect(organizer.code).toBe(142);

    // An organizer starts a line with a member who never wrote.
    const { messageId } = await send(owner, { kind: 'organizers', memberId: mikaRow }, 'Hi Mika');
    expect(await canRead(mika, messageId)).toBe(true);
    expect(await canRead(anna, messageId)).toBe(false);
  });

  it('tells the other side when the talk turns or resumes, and emails only after a pause', async () => {
    const line = { kind: 'organizers', memberId: annaRow };
    const before = t.mailer.outbox.length;
    const ownerTold = (await notifications(owner, 'chat_private')).length;
    const annaTold = (await notifications(anna, 'chat_private')).length;

    // Anna wrote first (above): the organizers were told, Carl too, in their hourly
    // email digest (docs/plans/web-push.md, D11), without the text.
    const digests = (
      await t.api('GET', `/classes/EmailDigest${where({ kind: 'organizer' })}`, { master: true })
    ).body.results as { to: string; items: { text: string }[] }[];
    const told = digests.filter((d) =>
      d.items.some((i) => i.text === 'Anna wrote to the organizers.'),
    );
    expect(told.map((d) => d.to).sort()).toEqual(['carl@example.test', 'olivia@example.test']);
    expect(JSON.stringify(told)).not.toContain('lost my ticket');

    // Anna again at once: nobody is told again.
    await send(anna, toOrganizers, 'It was in my bag');
    expect(await notifications(owner, 'chat_private')).toHaveLength(ownerTold);

    // The talk turns to Anna: she is told in the app, without an email.
    await send(carl, line, 'Good, see you at the pier');
    expect(await notifications(anna, 'chat_private')).toHaveLength(annaTold + 1);
    expect(t.mailer.outbox.slice(before).filter((m) => m.to === anna.email)).toHaveLength(0);

    // After a pause, the next message is emailed too.
    const { threadId } = await send(anna, toOrganizers, 'Thanks!');
    const thread = await t.api('GET', `/classes/Thread/${threadId}`, { master: true });
    const at = new Date(Date.now() - 20 * 60_000).toISOString();
    await t.api('PUT', `/classes/Thread/${threadId}`, {
      master: true,
      body: { lastMessage: { ...thread.body.lastMessage, authorId: carlRow, at } },
    });
    await send(carl, line, 'Bus is 10 minutes late');
    expect(t.mailer.outbox.slice(before).filter((m) => m.to === anna.email)).toHaveLength(1);
  });

  it('pins only in the group chat', async () => {
    const { messageId } = await send(anna, toOrganizers, 'Pin me?');
    const res = await t.call('pinChatMessage', { messageId, pinned: true }, owner.session);
    expect(res.code).toBe(142);
  });
});

describe('inbox and unread', () => {
  it('lists the member’s own line and the organizers’ lines, with what is unread', async () => {
    const mine = await inbox(anna);
    expect(mine.lines).toHaveLength(1);
    expect(mine.lines[0].memberId).toBe(annaRow);
    expect(mine.isOrganizer).toBe(false);

    // Mika's line exists because the owner wrote to him; the guide never wrote.
    const organizers = await inbox(carl);
    expect(organizers.isOrganizer).toBe(true);
    expect(organizers.lines.map((l: { memberId: string }) => l.memberId).sort()).toEqual(
      [annaRow, mikaRow].sort(),
    );
    const guideView = await inbox(guide);
    expect(guideView.lines[0]).toMatchObject({ threadId: null, unread: 0 });
  });

  it('counts others’ messages since the member last read, and marking read clears them', async () => {
    const start = await inbox(mika);
    await send(anna, group, 'One');
    await send(anna, group, 'Two');
    await send(mika, group, 'Mine');
    const after = await inbox(mika);
    expect(after.group.unread).toBe(start.group.unread + 2);

    const { createdAt } = await send(anna, group, 'Three');
    await t.ok('markChatRead', { threadId: after.group.threadId, upTo: createdAt }, mika.session);
    expect((await inbox(mika)).group.unread).toBe(0);
    // Reading never moves back.
    await t.ok(
      'markChatRead',
      { threadId: after.group.threadId, upTo: '2020-01-01T00:00:00Z' },
      mika.session,
    );
    expect((await inbox(mika)).group.unread).toBe(0);
  });

  it('refuses marking a line the member does not belong to', async () => {
    const line = (await inbox(owner)).lines.find(
      (l: { memberId: string }) => l.memberId === annaRow,
    );
    const res = await t.call(
      'markChatRead',
      { threadId: line.threadId, upTo: new Date().toISOString() },
      mika.session,
    );
    expect(res.code).toBe(101);
  });
});

describe('archived trips and removed members', () => {
  it('an archived trip keeps its chat to read, takes no new messages, still allows deleting', async () => {
    const { messageId } = await send(anna, group, 'Last one before we go');
    await t.ok('setTripArchived', { tripId, archived: true }, owner.session);
    const res = await t.call(
      'sendChatMessage',
      { tripId, to: group, text: 'Too late', clientId: 'z1' },
      anna.session,
    );
    expect(res.error).toBe('TRIP_ARCHIVED');
    expect(await canRead(mika, messageId)).toBe(true);
    await t.ok('deleteChatMessage', { messageId }, anna.session);
    await t.ok('setTripArchived', { tripId, archived: false }, owner.session);
  });

  it('removing a member deletes what they wrote, their line and their reactions', async () => {
    const { messageId: ownerMessage } = await send(owner, group, 'Rooms are ready');
    await t.ok(
      'reactToChatMessage',
      { messageId: ownerMessage, reaction: 'party', on: true },
      mika.session,
    );
    const { messageId: mikaMessage } = await send(mika, group, 'Great');
    await t.ok('removeMember', { tripId, memberId: mikaRow }, owner.session);

    expect((await t.api('GET', `/classes/Message/${mikaMessage}`, { master: true })).status).toBe(
      404,
    );
    expect((await message(ownerMessage)).reactions.party).not.toContain(mikaRow);
    const lines = await t.api('GET', `/classes/Thread${where({ key: `organizers:${mikaRow}` })}`, {
      master: true,
    });
    expect(lines.body.results).toHaveLength(0);
    const written = await t.api(
      'GET',
      `/classes/Message${where({ authorMember: { __type: 'Pointer', className: 'TripMember', objectId: mikaRow } })}`,
      { master: true },
    );
    expect(written.body.results).toHaveLength(0);
    expect(ownerRow).toBeTruthy();
  });
});
