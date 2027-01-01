import { distanceMeters, type GeoPoint } from './schemas/geo';
import type { ActivityLocation } from './schemas/activity';

/**
 * An important change that asks for a confirm (docs/plans/close-at-hand.md,
 * section 2): what the step was and what it is now, as members read it. Kept in
 * the `config` of the step's `change` action, and shown by the editor before
 * the organizer saves.
 */
export interface StepFacts {
  startAt: string;
  endAt?: string;
  allDay?: boolean;
  place?: string;
  address?: string;
  geo?: GeoPoint;
  /** A transport step's pickup and drop-off. */
  from?: string;
  to?: string;
  cancelled?: boolean;
}

export interface ChangeAsk {
  was: StepFacts;
  now: StepFacts;
  /** What it was before the first change still waiting for a confirm. */
  first: StepFacts;
  /** Somebody confirmed a change in between, so taking it all back is news to them. */
  confirmed?: boolean;
}

export const changeParts = ['cancelled', 'time', 'from', 'to', 'place'] as const;
export type ChangePart = (typeof changeParts)[number];

type Place = Pick<ActivityLocation, 'name' | 'address' | 'geo'>;

export function stepFacts(step: {
  type: string;
  startAt: string | Date;
  endAt?: string | Date | null;
  allDay?: boolean;
  location?: Partial<Place> | null;
  config?: unknown;
  status?: string;
}): StepFacts {
  const iso = (value: string | Date) => new Date(value).toISOString();
  const legs = (step.type === 'transport' ? step.config : null) as {
    from?: Partial<Place>;
    to?: Partial<Place>;
  } | null;
  const name = (place?: Partial<Place>) => place?.name || place?.address;
  const from = name(legs?.from);
  const to = name(legs?.to);
  return {
    startAt: iso(step.startAt),
    ...(step.endAt ? { endAt: iso(step.endAt) } : {}),
    ...(step.allDay ? { allDay: true } : {}),
    ...(step.location?.name ? { place: step.location.name } : {}),
    ...(step.location?.address ? { address: step.location.address } : {}),
    ...(step.location?.geo ? { geo: step.location.geo } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(step.status === 'cancelled' ? { cancelled: true } : {}),
  };
}

/** A pin nudged on the map is not another place. */
const SAME_PLACE_M = 75;

function moved(was: StepFacts, now: StepFacts): boolean {
  if (was.place !== now.place) return true;
  if (was.geo && now.geo) return distanceMeters(was.geo, now.geo) > SAME_PLACE_M;
  return (was.address ?? '') !== (now.address ?? '');
}

/** What differs, in the order members read it. */
export function changedParts(was: StepFacts, now: StepFacts): ChangePart[] {
  const differs: Record<ChangePart, boolean> = {
    cancelled: Boolean(was.cancelled) !== Boolean(now.cancelled),
    time:
      was.startAt !== now.startAt ||
      (was.endAt ?? null) !== (now.endAt ?? null) ||
      Boolean(was.allDay) !== Boolean(now.allDay),
    from: (was.from ?? '') !== (now.from ?? ''),
    to: (was.to ?? '') !== (now.to ?? ''),
    place: moved(was, now),
  };
  // Cancelled says it all.
  if (differs.cancelled && now.cancelled) return ['cancelled'];
  return changeParts.filter((part) => differs[part]);
}

/**
 * When the question closes: as the step begins, by its old time or its new
 * one, whichever comes first and is still ahead. Null once both are past:
 * there is nobody left to ask.
 */
export function changeDeadline(was: StepFacts, now: StepFacts, at: Date): Date | null {
  const ahead = [was.startAt, now.startAt]
    .map((s) => Date.parse(s))
    .filter((t) => t > at.getTime());
  return ahead.length ? new Date(Math.min(...ahead)) : null;
}

/** A change this close is worth asking everyone about (D1). */
const SUGGEST_MS = 48 * 3_600_000;

export function suggestsConfirm(was: StepFacts, now: StepFacts, at: Date): boolean {
  const deadline = changeDeadline(was, now, at);
  return Boolean(deadline && deadline.getTime() - at.getTime() <= SUGGEST_MS);
}
