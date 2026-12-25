import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { probeVideo, sniffContainer, videoToolsAvailable } from '../src/files/video';

/**
 * ffprobe and ffmpeg read only the uploaded file, as the container its first
 * bytes announce: a "video" that is really a playlist must not make the
 * server fetch anything (docs/plans/security-review.md, S8).
 */
const tools = { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe' };
const available = await videoToolsAvailable(tools);
const dir = await mkdtemp(join(tmpdir(), 'video-test-'));
afterAll(() => rm(dir, { recursive: true, force: true }));

const file = async (name: string, bytes: Buffer | string) => {
  const path = join(dir, name);
  await writeFile(path, bytes);
  return path;
};

describe('the container a file announces', () => {
  it('is read from its first bytes', async () => {
    const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom')]);
    expect(await sniffContainer(await file('a.mp4', mp4))).toBe('mp4');
    const webm = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
    expect(await sniffContainer(await file('a.webm', webm))).toBe('webm');
    expect(await sniffContainer(await file('a.m3u8.mp4', '#EXTM3U\n#EXT-X-ENDLIST\n'))).toBeNull();
    expect(await sniffContainer(await file('tiny.mp4', 'ab'))).toBeNull();
  });
});

describe.skipIf(!available)('probing an upload', () => {
  it('never fetches what a disguised playlist points at', async () => {
    let hits = 0;
    const server = createServer((_req, res) => {
      hits += 1;
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const playlist = [
      '#EXTM3U',
      '#EXT-X-TARGETDURATION:10',
      '#EXTINF:10,',
      `http://127.0.0.1:${port}/segment.ts`,
      '#EXT-X-ENDLIST',
      '',
    ].join('\n');
    try {
      expect(await probeVideo(tools, await file('clip.mp4', playlist))).toBeNull();
      expect(hits).toBe(0);
    } finally {
      server.close();
    }
  });
});
