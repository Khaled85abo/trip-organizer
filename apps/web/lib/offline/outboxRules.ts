/**
 * The outbox's rules (docs/plans/offline.md, step 6), pure: which writes may
 * wait for the connection, and which row each concerns. A write made without
 * signal is a paused TanStack mutation under `OUTBOX_KEY`; it is kept with the
 * account's copy on the phone, sent in order once the server answers, and the
 * server stays authoritative: a refusal (a passed deadline, a full slot) is
 * shown on its row.
 */
export const OUTBOX_KEY = ['outbox'] as const;

/**
 * The writes that wait: answering a to-do, a meal, travel or slot choice, the
 * passport's *I was here*, the meal check, sitting a step out, keeping a meal for later, a guide's
 * ticks in a roll call, a line for the trip book and *I've landed* for the people at home. Check-in and *running late* join when those features exist; everything else needs a connection, as before.
 */
export const outboxFunctions = [
  'completeAction',
  'saveChoice',
  'stampPassport',
  'checkMeal',
  'skipStep',
  'keepMeal',
  'rollCallTick',
  'saveDayLine',
  'reportHomeLeg',
] as const;
export type OutboxFunction = (typeof outboxFunctions)[number];

export interface OutboxWrite {
  fn: OutboxFunction;
  params: Record<string, unknown>;
  tripId: string;
  /** The row it concerns: the to-do (action), the step (activity), the member (roll call), the day (a line) or the journey. */
  target: string;
  /** When the member made it, on their phone. */
  at: string;
}

export const isOutboxFunction = (fn: unknown): fn is OutboxFunction =>
  typeof fn === 'string' && (outboxFunctions as readonly string[]).includes(fn);

export const isOutboxKey = (key: unknown): boolean =>
  Array.isArray(key) && key[0] === OUTBOX_KEY[0] && isOutboxFunction(key[1]);

/** The row a write concerns: a to-do its action, a tick its member, a line its day; the rest concern their step. */
export function outboxTarget(fn: OutboxFunction, params: Record<string, unknown>): string {
  const id =
    fn === 'completeAction'
      ? params.actionId
      : fn === 'rollCallTick'
        ? params.memberId
        : fn === 'saveDayLine'
          ? params.day
          : fn === 'reportHomeLeg'
            ? params.legId
            : params.activityId;
  return typeof id === 'string' ? id : '';
}

export interface OutboxEntry {
  id: number;
  write: OutboxWrite;
  status: 'idle' | 'pending' | 'success' | 'error';
  paused: boolean;
  error: unknown;
}

/** What a row shows: waiting to send, refused by the server (with why), or nothing. */
export function outboxStateFor(
  entries: OutboxEntry[],
  target: string,
  isConnection: (error: unknown) => boolean,
): { waiting: boolean; refused: OutboxEntry | null } {
  const mine = entries.filter((e) => e.write.target === target);
  return {
    waiting: mine.some((e) => e.status === 'pending'),
    // The last refusal for the row; a lost connection is not a refusal (it is retried).
    refused:
      [...mine].reverse().find((e) => e.status === 'error' && !isConnection(e.error)) ?? null,
  };
}
