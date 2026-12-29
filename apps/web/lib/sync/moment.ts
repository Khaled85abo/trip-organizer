import { SYNC_COUNT_FROM, type SyncMoment } from '@trip-organizer/shared';

/** Seconds a glow takes to swell and fade: half a flash a second, far below what is unsafe. */
export const GLOW_SECONDS = 2;
/** Seconds a wave takes to rise and sink. */
export const WAVE_SECONDS = 4;

export type SyncPhase =
  | { phase: 'ready'; secondsLeft: number }
  /** `second`: whole seconds since the start, by the server's clock. */
  | { phase: 'on'; second: number }
  | { phase: 'over' };

/** Where a moment is at `now` on the server's clock. */
export function syncPhase(moment: SyncMoment, now: number): SyncPhase {
  const start = Date.parse(moment.startAt);
  if (now < start) return { phase: 'ready', secondsLeft: Math.ceil((start - now) / 1000) };
  if (now >= Date.parse(moment.endsAt)) return { phase: 'over' };
  return { phase: 'on', second: Math.floor((now - start) / 1000) };
}

/** Until the next whole second from the start, when every phone changes together. */
export function untilNextSecond(moment: SyncMoment, now: number): number {
  const into = (((now - Date.parse(moment.startAt)) % 1000) + 1000) % 1000;
  return 1000 - into;
}

/** The number the countdown shows; 0 once there is nothing left to count. */
export const countAt = (second: number): number => Math.max(0, SYNC_COUNT_FROM - second);

/** The first half of a wave goes up. */
export const waveIsUp = (second: number): boolean => second % WAVE_SECONDS < WAVE_SECONDS / 2;

/**
 * Where a repeating animation has to begin on this phone to be where it is on
 * the others: a negative delay, as if it had run since the moment's start.
 */
export function animationDelay(moment: SyncMoment, now: number, periodSeconds: number): string {
  const into = (now - Date.parse(moment.startAt)) % (periodSeconds * 1000);
  return `${-Math.round(into)}ms`;
}
