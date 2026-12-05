import { spawn } from 'node:child_process';

/**
 * Videos with ffmpeg (docs/06-architecture.md#files). The server never trusts
 * a video's container: ffprobe reads what is inside, and the original is
 * rewritten stream by stream (`-c copy`, no quality lost) without any
 * metadata: phones store where a clip was filmed in it, and cameras such as
 * GoPros add a GPS track as a data stream, which is dropped too. Only the
 * first video stream and the first audio stream are kept.
 */
export interface VideoTools {
  ffmpeg: string;
  ffprobe: string;
}

export interface VideoProbe {
  container: 'mp4' | 'webm';
  durationSec: number;
  codec: string;
  width: number;
  height: number;
  audioCodec?: string;
  /** When it was filmed, from the container, before metadata is removed. */
  takenAt?: string;
}

export class ToolFailed extends Error {}

function run(
  command: string,
  args: string[],
  { capture = true }: { capture?: boolean } = {},
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', capture ? 'pipe' : 'ignore', 'pipe'] });
    const out: Buffer[] = [];
    let err = '';
    child.stdout?.on('data', (chunk: Buffer) => out.push(chunk));
    child.stderr?.on('data', (chunk: Buffer) => {
      if (err.length < 4000) err += chunk.toString();
    });
    child.on('error', (e) => reject(new ToolFailed(e.message)));
    child.on('close', (code) =>
      code === 0
        ? resolve(Buffer.concat(out))
        : reject(new ToolFailed(err.trim() || `exit ${code}`)),
    );
  });
}

let available: Promise<boolean> | undefined;

/** Whether ffmpeg and ffprobe run here. Asked once per process. */
export function videoToolsAvailable(tools: VideoTools): Promise<boolean> {
  available ??= Promise.all([run(tools.ffprobe, ['-version']), run(tools.ffmpeg, ['-version'])])
    .then(() => true)
    .catch(() => false);
  return available;
}

interface ProbeJson {
  format?: { format_name?: string; duration?: string; tags?: Record<string, string> };
  streams?: {
    codec_type?: string;
    codec_name?: string;
    width?: number;
    height?: number;
    tags?: Record<string, string>;
    side_data_list?: { rotation?: number }[];
  }[];
}

/** Reads a file's container and streams. Null when it is not a video we take. */
export async function probeVideo(tools: VideoTools, path: string): Promise<VideoProbe | null> {
  const raw = await run(tools.ffprobe, [
    '-v',
    'error',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    path,
  ]).catch(() => null);
  if (!raw) return null;
  const json = JSON.parse(raw.toString()) as ProbeJson;
  const format = json.format?.format_name ?? '';
  const container = /mp4|mov|3gp|m4a/.test(format)
    ? 'mp4'
    : /webm|matroska/.test(format)
      ? 'webm'
      : null;
  const video = json.streams?.find((s) => s.codec_type === 'video' && s.width && s.height);
  if (!container || !video?.codec_name) return null;
  // Still images (cover art) are video streams too; a clip has a duration.
  const durationSec = Number(json.format?.duration ?? 0);
  if (!(durationSec > 0)) return null;
  const audio = json.streams?.find((s) => s.codec_type === 'audio');
  const rotation = Math.abs(video.side_data_list?.find((d) => d.rotation)?.rotation ?? 0);
  const turned = rotation === 90 || rotation === 270;
  const created =
    json.format?.tags?.['com.apple.quicktime.creationdate'] ?? json.format?.tags?.creation_time;
  const takenAt = created && !Number.isNaN(Date.parse(created)) ? new Date(created) : undefined;
  return {
    container,
    durationSec: Math.round(durationSec * 10) / 10,
    codec: video.codec_name,
    width: turned ? video.height! : video.width!,
    height: turned ? video.width! : video.height!,
    ...(audio?.codec_name ? { audioCodec: audio.codec_name } : {}),
    ...(takenAt && takenAt.getUTCFullYear() > 1970 ? { takenAt: takenAt.toISOString() } : {}),
  };
}

/**
 * The original, rewritten without metadata, data streams or chapters. The
 * picture and sound are copied as they are. MP4s are rewritten for playback
 * while downloading (`faststart`).
 */
export async function stripVideo(
  tools: VideoTools,
  input: string,
  output: string,
  container: VideoProbe['container'],
) {
  await run(
    tools.ffmpeg,
    [
      '-y',
      '-v',
      'error',
      '-i',
      input,
      '-map',
      '0:v:0',
      '-map',
      '0:a:0?',
      '-c',
      'copy',
      '-map_metadata',
      '-1',
      '-map_chapters',
      '-1',
      '-dn',
      '-sn',
      ...(container === 'mp4' ? ['-movflags', '+faststart', '-f', 'mp4'] : ['-f', 'webm']),
      output,
    ],
    { capture: false },
  );
}

/** One frame, as PNG bytes, to make the poster from. */
export function posterFrame(tools: VideoTools, input: string, atSec: number): Promise<Buffer> {
  return run(tools.ffmpeg, [
    '-v',
    'error',
    '-ss',
    atSec.toFixed(2),
    '-i',
    input,
    '-frames:v',
    '1',
    '-f',
    'image2pipe',
    '-vcodec',
    'png',
    '-',
  ]);
}

/** Whether every browser plays the stripped original as it is. */
export function playsEverywhere(probe: VideoProbe): boolean {
  return (
    probe.container === 'mp4' &&
    probe.codec === 'h264' &&
    (!probe.audioCodec || probe.audioCodec === 'aac' || probe.audioCodec === 'mp3')
  );
}

/**
 * A copy every browser plays: H.264 and AAC in MP4, at most `maxSide` pixels
 * on the long side, ready to stream (worker job; it takes a while).
 */
export async function transcodeForPlayback(
  tools: VideoTools,
  input: string,
  output: string,
  maxSide: number,
) {
  const fit = `scale='if(gte(iw,ih),min(${maxSide},iw),-2)':'if(gte(iw,ih),-2,min(${maxSide},ih))'`;
  await run(
    tools.ffmpeg,
    [
      '-y',
      '-v',
      'error',
      '-i',
      input,
      '-map',
      '0:v:0',
      '-map',
      '0:a:0?',
      '-vf',
      fit,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-map_metadata',
      '-1',
      '-movflags',
      '+faststart',
      '-f',
      'mp4',
      output,
    ],
    { capture: false },
  );
}
