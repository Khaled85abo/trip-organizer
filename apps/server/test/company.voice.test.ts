import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { StoredFile } from '@trip-organizer/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { byteRange } from '../src/files/store';
import { probeVideo, videoToolsAvailable } from '../src/files/video';
import { sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/** Voice messages in the chat (docs/plans/in-good-company.md, section 6). */
const tools = { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe' };
const available = await videoToolsAvailable(tools);
const exec = promisify(execFile);

/** A recording as a browser makes it: written to a pipe, so it never says how long it is. */
async function recording(seconds: number, format: 'webm' | 'mp4' = 'webm', extra: string[] = []) {
  const { stdout } = await exec(
    'ffmpeg',
    [
      ...['-v', 'error', '-f', 'lavfi', '-i', `sine=frequency=300:duration=${seconds}`],
      ...extra,
      ...['-metadata', 'title=At home', '-metadata', 'location=+59.3293+018.0686/'],
      ...(format === 'webm'
        ? ['-c:a', 'libopus', '-b:a', '24k', '-f', 'webm']
        : ['-c:a', 'aac', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4']),
      '-',
    ],
    { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 },
  );
  return stdout;
}

describe('part of a file', () => {
  it('is what the header asks for', () => {
    expect(byteRange(undefined, 100)).toBeNull();
    expect(byteRange('bytes=0-1', 100)).toEqual({ start: 0, end: 1 });
    expect(byteRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 });
    expect(byteRange('bytes=90-500', 100)).toEqual({ start: 90, end: 99 });
    expect(byteRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 });
    expect(byteRange('bytes=100-', 100)).toBe('NONE');
    expect(byteRange('bytes=5-2', 100)).toBe('NONE');
    // Several parts, or nonsense: the whole file is a correct answer.
    expect(byteRange('bytes=0-1,4-5', 100)).toBeNull();
    expect(byteRange('bytes=-', 100)).toBeNull();
  });
});

describe.skipIf(!available)('voice messages', () => {
  let t: TestServer;
  let owner: TestUser;
  let anna: TestUser;
  let mika: TestUser;
  let tripId: string;
  let annaRow: string;
  let n = 0;

  const upload = (user: TestUser, bytes: Buffer) =>
    t.upload(user.session, tripId, 'voice', bytes, { type: 'audio/webm', name: 'voice.webm' });
  const say = async (
    user: TestUser,
    extra: Record<string, unknown> = {},
    to = { kind: 'trip' },
  ) => {
    const { body } = await upload(user, await recording(1));
    return t.ok<{ messageId: string; threadId: string }>(
      'sendChatMessage',
      { tripId, to, clientId: `v${++n}`, voiceId: body.uploadId, ...extra },
      user.session,
    );
  };
  const row = async (id: string) =>
    (await t.api('GET', `/classes/Message/${id}`, { master: true })).body;
  const seen = (user: TestUser, id: string) =>
    t.api('GET', `/classes/Message/${id}`, { session: user.session });
  const urlOf = async (user: TestUser, id: string) =>
    (
      await t.ok<{ files: Record<string, { url: string; contentType: string }[]> }>(
        'fileUrls',
        { className: 'Message', ids: [id], variant: 'full' },
        user.session,
      )
    ).files[id]?.[0];

  beforeAll(async () => {
    t = await startTestServer();
    [owner, anna, mika] = await Promise.all([
      t.signIn('olivia'),
      t.signIn('anna'),
      t.signIn('mika'),
    ]);
    tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
    annaRow = await t.join(tripId, owner, anna);
    await t.join(tripId, owner, mika);
  });
  afterAll(() => t.close());

  it('are measured and written again as one format, without what else they carried', async () => {
    for (const format of ['webm', 'mp4'] as const) {
      const res = await upload(anna, await recording(2, format));
      expect(res.status).toBe(201);
      expect(res.body.file).toMatchObject({ contentType: 'audio/mp4' });
      expect(res.body.file.durationSec).toBeCloseTo(2, 0);
      expect(res.body.file.peaks).toHaveLength(40);
      expect(Math.max(...res.body.file.peaks)).toBe(100);
      expect(res.body.file.key).toBeUndefined();
      expect(res.body.file.name).toBeUndefined();
      const stored = (await t.api('GET', `/classes/Upload/${res.body.uploadId}`, { master: true }))
        .body.file as StoredFile;
      const kept = await t.server.files.get(stored.key);
      const bytes = Buffer.concat(await kept!.body.toArray());
      expect(bytes.subarray(4, 8).toString()).toBe('ftyp');
      expect(bytes.toString('latin1')).not.toMatch(/At home|59\.3293/);
    }
  });

  it('are refused when too long, or when they hold no sound', async () => {
    const long = await upload(anna, await recording(126));
    expect([long.status, long.body.error]).toEqual([413, 'TOO_LONG']);
    const nothing = await upload(anna, Buffer.from('#EXTM3U\nhttp://127.0.0.1/secret\n'));
    expect([nothing.status, nothing.body.error]).toEqual([415, 'UNSUPPORTED_TYPE']);
    const silent = await exec(
      'ffmpeg',
      '-v error -f lavfi -i color=size=64x64:duration=1 -c:v libx264 -movflags frag_keyframe+empty_moov -f mp4 -'.split(
        ' ',
      ),
      { encoding: 'buffer' },
    );
    const picture = await upload(anna, silent.stdout);
    expect([picture.status, picture.body.error]).toEqual([415, 'UNSUPPORTED_TYPE']);
  });

  it('keep only the sound of a film', async () => {
    const film = await recording(1, 'mp4', ['-f', 'lavfi', '-i', 'color=size=64x64:duration=1']);
    const res = await upload(anna, film);
    expect(res.status).toBe(201);
    expect(res.body.file.width).toBeUndefined();
    const stored = (await t.api('GET', `/classes/Upload/${res.body.uploadId}`, { master: true }))
      .body.file as StoredFile;
    const kept = await t.server.files.get(stored.key);
    const { mkdtemp, rm, writeFile } = await import('node:fs/promises');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const dir = await mkdtemp(join(tmpdir(), 'voice-test-'));
    try {
      const path = join(dir, 'kept.m4a');
      await writeFile(path, Buffer.concat(await kept!.body.toArray()));
      expect(await probeVideo(tools, path)).toBeNull();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('are heard by those in the conversation, who never learn where they are stored', async () => {
    const { messageId } = await say(anna);
    const message = (await seen(mika, messageId)).body;
    expect(message.text).toBeUndefined();
    expect(message.voice).toBeUndefined();
    expect(message.voiceInfo).toMatchObject({ contentType: 'audio/mp4' });
    expect(message.voiceInfo.key).toBeUndefined();
    const file = await urlOf(mika, messageId);
    expect(file?.contentType).toBe('audio/mp4');
    // As an iPhone asks for it: the first two bytes, then the rest.
    const part = await fetch(file!.url, { headers: { Range: 'bytes=0-1' } });
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toMatch(/^bytes 0-1\/\d+$/);
    expect((await part.arrayBuffer()).byteLength).toBe(2);
    const whole = await fetch(file!.url);
    expect(whole.status).toBe(200);
    expect(whole.headers.get('accept-ranges')).toBe('bytes');

    const inbox = await t.ok('chatInbox', { tripId }, mika.session);
    expect(inbox.group.lastMessage).toMatchObject({ id: messageId, voice: expect.any(Number) });
    expect(inbox.group.lastMessage.deleted).toBeUndefined();
  });

  it('on a private line are for that member and the organizers', async () => {
    const { messageId } = await say(anna, {}, { kind: 'organizers' });
    expect(await urlOf(owner, messageId)).toBeDefined();
    expect(await urlOf(mika, messageId)).toBeUndefined();
  });

  it('belong to whoever recorded them, and are used once', async () => {
    const { body } = await upload(anna, await recording(1));
    const params = { tripId, to: { kind: 'trip' }, clientId: `v${++n}`, voiceId: body.uploadId };
    expect((await t.call('sendChatMessage', params, mika.session)).code).toBe(119);
    const first = await t.ok<{ messageId: string }>('sendChatMessage', params, anna.session);
    // Sent again after a lost answer: the same message.
    const again = await t.ok<{ messageId: string }>('sendChatMessage', params, anna.session);
    expect(again.messageId).toBe(first.messageId);
    const other = { ...params, clientId: `v${++n}` };
    expect((await t.call('sendChatMessage', other, anna.session)).code).toBe(119);
  });

  it('can be given their words later, and better ones', async () => {
    const { messageId } = await say(anna);
    const edit = (text: string) => t.ok('editChatMessage', { messageId, text }, anna.session);
    await edit('We are ten minutes late');
    expect(await row(messageId)).toMatchObject({ text: 'We are ten minutes late' });
    expect((await row(messageId)).history).toBeUndefined();
    await edit('We are twenty minutes late');
    const after = await row(messageId);
    expect(after.history).toHaveLength(1);
    expect(after.voiceInfo).toBeDefined();
  });

  it('are gone with the message', async () => {
    const { messageId } = await say(anna, { text: 'Hello' });
    const key = (await row(messageId)).voice.key as string;
    expect(await t.server.files.stat(key)).not.toBeNull();
    await t.ok('deleteChatMessage', { messageId }, owner.session);
    const after = await row(messageId);
    expect(after.voice).toBeUndefined();
    expect(after.voiceInfo).toBeUndefined();
    expect(await t.server.files.stat(key)).toBeNull();
    const inbox = await t.ok('chatInbox', { tripId }, mika.session);
    expect(inbox.group.lastMessage).toMatchObject({ deleted: true });
  });

  it('are gone with the member', async () => {
    const mine = await say(anna);
    const answer = await say(owner, {}, { kind: 'organizers', memberId: annaRow } as never);
    const keys = await Promise.all(
      [mine, answer].map(async (m) => (await row(m.messageId)).voice.key as string),
    );
    await t.ok('removeMember', { tripId, memberId: annaRow }, owner.session);
    for (const key of keys) expect(await t.server.files.stat(key)).toBeNull();
  });
});
