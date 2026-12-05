import type { ActionAudience, ActionKind, ResponseStatus } from './schemas/action';
import { zonedDateTimeToUtc } from './time';

/**
 * Which actions are open for a member (docs/07-data-model.md#action). The
 * same rules drive the Journey view badges, the actions hub, the organizer
 * dashboard, reminders and deadline fallbacks, on the client and the server.
 */
export interface ActionState {
  id: string;
  activityId?: string;
  kind: ActionKind;
  required: boolean;
  audience: ActionAudience;
  deadline?: string;
  /** Set once the deadline passed and the fallback was applied. */
  closedAt?: string;
  /** For module RSVP actions: the activity whose participants this decides. */
  moduleKey?: string;
}

export interface ResponseState {
  actionId: string;
  status: ResponseStatus;
  value?: Record<string, unknown>;
}

/** Activities a member takes part in: everything except opt-in ones they have not said yes to. */
export function joinedOptInActivities(
  actions: readonly ActionState[],
  responses: readonly ResponseState[],
): Set<string> {
  const byAction = new Map(responses.map((r) => [r.actionId, r]));
  const joined = new Set<string>();
  for (const action of actions) {
    if (action.moduleKey !== 'rsvp' || !action.activityId) continue;
    const response = byAction.get(action.id);
    if (response?.status !== 'declined' && response?.value?.answer === 'yes') {
      joined.add(action.activityId);
    }
  }
  return joined;
}

/** Whether an action asks this member at all. */
export function appliesTo(action: ActionState, joinedOptIn: ReadonlySet<string>): boolean {
  if (action.audience === 'everyone') return true;
  // `participants` on an activity everyone takes part in is the same as everyone;
  // the server only sets it on opt-in activities.
  return action.activityId ? joinedOptIn.has(action.activityId) : true;
}

export interface OpenAction<A extends ActionState> {
  action: A;
  overdue: boolean;
}

/** Required, applicable, unanswered actions, soonest deadline first. */
export function openActionsFor<A extends ActionState>(
  actions: readonly A[],
  responses: readonly ResponseState[],
  now: Date = new Date(),
): OpenAction<A>[] {
  const answered = new Set(responses.map((r) => r.actionId));
  const joined = joinedOptInActivities(actions, responses);
  return actions
    .filter((a) => a.required && !answered.has(a.id) && appliesTo(a, joined))
    .filter((a) => !a.closedAt)
    .map((action) => ({
      action,
      overdue: Boolean(action.deadline && Date.parse(action.deadline) < now.getTime()),
    }))
    .sort(
      (a, b) =>
        (a.action.deadline ? Date.parse(a.action.deadline) : Infinity) -
        (b.action.deadline ? Date.parse(b.action.deadline) : Infinity),
    );
}

/** Progress for the actions hub: applicable required actions and how many are answered. */
export function actionProgress(
  actions: readonly ActionState[],
  responses: readonly ResponseState[],
): { done: number; total: number } {
  const joined = joinedOptInActivities(actions, responses);
  const applicable = actions.filter((a) => a.required && appliesTo(a, joined));
  const answered = new Set(responses.map((r) => r.actionId));
  return {
    done: applicable.filter((a) => answered.has(a.id) || a.closedAt).length,
    total: applicable.length,
  };
}

export type DeadlineUrgency = 'none' | 'relaxed' | 'soon' | 'urgent' | 'overdue';

/** Colour grading for deadlines: urgent within a day, soon within three. */
export function deadlineUrgency(
  deadline: string | Date | undefined | null,
  now: Date = new Date(),
): DeadlineUrgency {
  if (!deadline) return 'none';
  const ms = new Date(deadline).getTime() - now.getTime();
  if (ms < 0) return 'overdue';
  if (ms < 24 * 3600_000) return 'urgent';
  if (ms < 72 * 3600_000) return 'soon';
  return 'relaxed';
}

/**
 * When choices close, relative to the activity's start: what an organizer
 * picks in the editor. `eve` is 18:00 on the day before, in the trip's time
 * zone. The server stores only the resulting instant (`choiceDeadline`), so
 * the editor recognizes a preset again by comparing the two times.
 */
export const deadlinePresets = ['30m', '1h', '3h', 'eve'] as const;
export type DeadlinePreset = (typeof deadlinePresets)[number];

const presetOffsetMs: Record<Exclude<DeadlinePreset, 'eve'>, number> = {
  '30m': 30 * 60_000,
  '1h': 3600_000,
  '3h': 3 * 3600_000,
};

function dayBefore(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** The instant choices close for a preset, given the activity's start in the trip's zone. */
export function deadlineFromPreset(
  preset: DeadlinePreset,
  start: { date: string; time: string },
  timeZone: string,
): Date {
  if (preset === 'eve') return zonedDateTimeToUtc(dayBefore(start.date), '18:00', timeZone);
  const startAt = zonedDateTimeToUtc(start.date, start.time, timeZone);
  return new Date(startAt.getTime() - presetOffsetMs[preset]);
}

/** The preset a stored deadline matches, if any. */
export function presetOfDeadline(
  deadline: Date,
  start: { date: string; time: string },
  timeZone: string,
): DeadlinePreset | null {
  return (
    deadlinePresets.find(
      (preset) => deadlineFromPreset(preset, start, timeZone).getTime() === deadline.getTime(),
    ) ?? null
  );
}
