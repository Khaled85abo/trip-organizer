/**
 * Voice messages in the chat (docs/plans/in-good-company.md, section 6).
 * What the phone, the server and the tests agree on: how long one is, and its
 * shape, the row of bars that shows where somebody speaks.
 */
export const VOICE_MAX_SECONDS = 120;
/**
 * The phone stops by itself at the limit; what arrives a moment longer (the
 * recorder's last chunk) is still taken.
 */
export const VOICE_SLACK_SECONDS = 3;
/** How many bars a message's shape has. */
export const VOICE_PEAKS = 40;
/** How fast it is played: as spoken, and faster for a long one. */
export const voiceSpeeds = [1, 1.5, 2] as const;
export type VoiceSpeed = (typeof voiceSpeeds)[number];

export const nextSpeed = (speed: number): VoiceSpeed =>
  voiceSpeeds[(voiceSpeeds.indexOf(speed as VoiceSpeed) + 1) % voiceSpeeds.length]!;

/**
 * Any number of loudness values as `count` bars from 0 to 100, measured
 * against the loudest one, so somebody who speaks softly has a shape too. A
 * recording of silence stays flat instead of showing its noise.
 */
export function shapeOf(levels: readonly number[], count = VOICE_PEAKS): number[] {
  if (!levels.length) return Array.from({ length: count }, () => 0);
  const loudest = levels.reduce((max, level) => Math.max(max, level), 0);
  if (loudest < 0.004) return Array.from({ length: count }, () => 0);
  return Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * levels.length) / count);
    const to = Math.max(from + 1, Math.floor(((i + 1) * levels.length) / count));
    const part = levels.slice(from, to);
    const level = part.reduce((max, value) => Math.max(max, value), 0);
    // The square root: quiet speech is seen beside loud speech, as it is heard.
    return Math.round(Math.sqrt(Math.max(0, level) / loudest) * 100);
  });
}
