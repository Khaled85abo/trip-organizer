import { shapeOf, VOICE_MAX_SECONDS, VOICE_SLACK_SECONDS } from '@trip-organizer/shared';
import { inputOf, run, sniffContainer, type VideoProbe, type VideoTools } from './video';

/**
 * Voice messages with ffmpeg (docs/plans/in-good-company.md, section 6). A
 * phone records AAC in MP4 or Opus in WebM, often without saying how long it
 * is, so the sound is decoded once to measure it. What is kept is a new file:
 * one channel of AAC in MP4, which every phone plays, without anything else
 * the recording carried.
 */
export interface VoiceProbe {
  container: VideoProbe['container'];
  durationSec: number;
  peaks: number[];
}

/** Samples a second: enough to measure how long and how loud, and quick to read. */
const MEASURE_RATE = 8000;
/** Fifty values a second go into the shape. */
const WINDOW = MEASURE_RATE / 50;
/** One second past the longest taken, so that "too long" can be told. */
const LISTEN_SECONDS = VOICE_MAX_SECONDS + VOICE_SLACK_SECONDS + 1;

/** How loud each fiftieth of a second is, 0 to 1. */
function levelsOf(pcm: Buffer): number[] {
  const levels: number[] = [];
  const samples = Math.floor(pcm.length / 2);
  for (let start = 0; start < samples; start += WINDOW) {
    const end = Math.min(samples, start + WINDOW);
    let sum = 0;
    for (let i = start; i < end; i++) {
      const value = pcm.readInt16LE(i * 2) / 32768;
      sum += value * value;
    }
    levels.push(Math.sqrt(sum / (end - start)));
  }
  return levels;
}

/** Listens to a recording. Null when there is nothing in it we take. */
export async function probeVoice(tools: VideoTools, path: string): Promise<VoiceProbe | null> {
  const container = await sniffContainer(path);
  if (!container) return null;
  const pcm = await run(
    tools.ffmpeg,
    [
      '-v',
      'error',
      ...inputOf(container, path),
      '-map',
      '0:a:0',
      '-t',
      String(LISTEN_SECONDS),
      '-ac',
      '1',
      '-ar',
      String(MEASURE_RATE),
      '-f',
      's16le',
      '-',
    ],
    { timeoutMs: 30_000 },
  ).catch(() => null);
  const durationSec = pcm ? pcm.length / 2 / MEASURE_RATE : 0;
  if (!pcm || durationSec < 0.2) return null;
  return {
    container,
    durationSec: Math.round(durationSec * 10) / 10,
    peaks: shapeOf(levelsOf(pcm)),
  };
}

/** The recording as every phone plays it, and nothing but the sound. */
export async function encodeVoice(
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
      ...inputOf(container, input),
      '-map',
      '0:a:0',
      '-vn',
      '-dn',
      '-sn',
      '-ac',
      '1',
      '-ar',
      '44100',
      '-c:a',
      'aac',
      '-b:a',
      '56k',
      '-map_metadata',
      '-1',
      '-map_chapters',
      '-1',
      '-movflags',
      '+faststart',
      '-f',
      'mp4',
      output,
    ],
    { capture: false, timeoutMs: 60_000 },
  );
}
