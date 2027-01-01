import {
  appliesTo,
  deadlineUrgency,
  joinedOptInActivities,
  utcToZonedDate,
} from '@trip-organizer/shared';
import type {
  MyChoice,
  MyResponse,
  PodView,
  Timeline,
  TimelineAction,
  TimelineActivity,
} from '@/lib/parse/timeline';

/**
 * The Journey view's model (docs/04-features.md#journey-view-p2--p3): one
 * point per activity, with what it asks of this member and where it sits in
 * time. Pure, so it can be tested and reused by the list view and to-dos.
 */
export type Phase = 'past' | 'now' | 'next' | 'future';
export type PointBadge = 'action' | 'deadline' | 'done' | 'cancelled' | null;

export interface Point {
  activity: TimelineActivity;
  day: string;
  phase: Phase;
  /** Actions that apply to this member, module actions first. */
  actions: TimelineAction[];
  open: TimelineAction[];
  responses: Map<string, MyResponse>;
  choice: MyChoice | null;
  pod: PodView | null;
  /** Taking part: always, unless opt-in and not (yet) a yes, or sat out. */
  joined: boolean;
  /** Sat out today (docs/plans/quiet-helpers.md, section 2): it asks nothing of the member. */
  skipped: boolean;
  changed: boolean;
  badge: PointBadge;
}

/** A change to confirm comes first, then the module's own questions, then the organizers'. */
const order: Record<TimelineAction['source'], number> = { change: 0, module: 1, organizer: 2 };

/** A cancelled step asks nothing more, but that it is cancelled can be confirmed. */
const stillAsks = (activity: TimelineActivity, action: TimelineAction) =>
  activity.status !== 'cancelled' || action.moduleKey === 'change';

const DEFAULT_LENGTH_MS = 60 * 60_000;

export function endOf(activity: TimelineActivity): number {
  if (activity.endAt) return Date.parse(activity.endAt);
  if (activity.allDay) return Date.parse(activity.startAt) + 24 * 3600_000;
  return Date.parse(activity.startAt) + DEFAULT_LENGTH_MS;
}

export function buildPoints(timeline: Timeline, now: Date = new Date()): Point[] {
  const joined = joinedOptInActivities(timeline.actions, timeline.responses);
  const responses = new Map(timeline.responses.map((r) => [r.actionId, r]));
  const changed = new Set(timeline.changes.map((c) => c.activityId).filter(Boolean));
  const skips = new Set(timeline.skips);
  const t = now.getTime();
  const sorted = [...timeline.activities].sort((a, b) => a.startAt.localeCompare(b.startAt));
  let nextAssigned = false;

  return sorted.map((activity) => {
    const skipped = skips.has(activity.id);
    const actions = timeline.actions
      .filter(
        (a) =>
          !skipped &&
          a.activityId === activity.id &&
          stillAsks(activity, a) &&
          appliesTo(a, joined),
      )
      .sort((a, b) => order[a.source] - order[b.source]);
    const open = actions.filter((a) => a.required && !a.closedAt && !responses.has(a.id));
    const start = Date.parse(activity.startAt);
    let phase: Phase;
    if (endOf(activity) <= t) phase = 'past';
    else if (start <= t) phase = 'now';
    else if (!nextAssigned) {
      phase = 'next';
      nextAssigned = true;
    } else phase = 'future';

    const cancelled = activity.status === 'cancelled';
    const soon = open.some((a) => ['urgent', 'overdue'].includes(deadlineUrgency(a.deadline, now)));
    const badge: PointBadge = cancelled
      ? 'cancelled'
      : open.length
        ? soon
          ? 'deadline'
          : 'action'
        : actions.some((a) => a.required && responses.has(a.id))
          ? 'done'
          : null;

    return {
      activity,
      day: utcToZonedDate(new Date(activity.startAt), timeline.trip.timeZone),
      phase,
      actions,
      open,
      responses,
      choice: timeline.choices.find((c) => c.activityId === activity.id) ?? null,
      pod:
        timeline.pods.find(
          (p) =>
            p.activityId === activity.id &&
            p.members.some((m) => m.memberId === timeline.me.memberId),
        ) ?? null,
      joined: !skipped && (activity.participation !== 'opt_in' || joined.has(activity.id)),
      skipped,
      changed: changed.has(activity.id),
      badge,
    };
  });
}

/**
 * The point the Journey view opens on: the member's current step. That is
 * what runs now (the one that started last, so a long stay that began on day
 * one does not hide today's lunch), unless it began on an earlier day and
 * something is still to come today; otherwise the next point; otherwise the
 * last. Cancelled points are passed over while there is anything else.
 */
export function initialFocus(points: Point[], today?: string): number {
  const live = points.filter((p) => p.activity.status !== 'cancelled');
  const pool = live.length ? live : points;
  const indexOf = (p: Point | undefined) => (p ? points.indexOf(p) : -1);
  const running = pool.filter((p) => p.phase === 'now');
  const latest = running.at(-1);
  const next = pool.find((p) => p.phase === 'next' || p.phase === 'future');
  if (latest) {
    const fromEarlierDay = today !== undefined && latest.day < today;
    if (!fromEarlierDay || next?.day !== today) return indexOf(latest);
  }
  if (next) return indexOf(next);
  return Math.max(points.length - 1, 0);
}

/** The actions that count towards *To do*: none of a step sat out, nor of a cancelled one. */
export function countedActions(timeline: Timeline): TimelineAction[] {
  const steps = new Map(timeline.activities.map((a) => [a.id, a]));
  return timeline.actions.filter((action) => {
    if (!action.activityId) return true;
    const step = steps.get(action.activityId);
    return !timeline.skips?.includes(action.activityId) && (!step || stillAsks(step, action));
  });
}

/** Open required actions that are not tied to an activity, such as trip-wide questions. */
export function tripLevelOpen(timeline: Timeline): TimelineAction[] {
  const answered = new Set(timeline.responses.map((r) => r.actionId));
  return timeline.actions.filter(
    (a) => !a.activityId && a.required && !a.closedAt && !answered.has(a.id),
  );
}
