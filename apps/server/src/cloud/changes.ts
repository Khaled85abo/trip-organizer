import {
  pickText,
  stepFacts,
  touchesNextHours,
  type Language,
  type TranslatableText,
} from '@trip-organizer/shared';
import { formatDateTime } from '../email/templates';
import {
  master,
  stepAudience,
  tripAcl,
  travellingMembers,
  type ParseObject,
  type ParseUser,
} from './context';
import { notify } from './notify';
import { serverMessages } from '../i18n/messages';
import type { CloudDeps, ParseSdk } from './types';

/**
 * The change log (docs/04-features.md#living-itinerary--change-awareness-p2):
 * every organizer change to the timeline, for "what's new since you last
 * looked", and a notification to members when a change matters to them.
 */
export type ChangeKind = 'created' | 'updated' | 'deleted' | 'cancelled' | 'partner_status';

/**
 * Fields members see. A change to one of these is worth telling them about.
 * `route` is a transport step's pickup and drop-off (`config.from`, `config.to`):
 * moving the bus pickup on the day must be told like moving the step
 * (docs/plans/web-push.md, D13).
 */
export const trackedFields = [
  'title',
  'startAt',
  'endAt',
  'location',
  'route',
  'status',
  'config',
] as const;
/** Changes worth an email, not just a glow in the app. */
const importantFields = new Set(['startAt', 'endAt', 'location', 'route']);

type Place = { name?: string; address?: string } | undefined;

/** A transport step's pickup and drop-off; nothing for other steps. */
function routeOf(activity: ParseObject): { from?: Place; to?: Place } | undefined {
  if (activity.get('type') !== 'transport') return undefined;
  const config = (activity.get('config') ?? {}) as { from?: Place; to?: Place };
  return { from: config.from, to: config.to };
}

type Snapshot = Partial<Record<(typeof trackedFields)[number], unknown>>;

export function snapshotOf(activity: ParseObject): Snapshot {
  return Object.fromEntries(
    trackedFields.map((f) => [f, f === 'route' ? routeOf(activity) : activity.get(f)]),
  );
}

/** The step as a question about a change reads it (docs/plans/close-at-hand.md, section 2). */
export function factsOf(activity: ParseObject) {
  return stepFacts({
    type: activity.get('type') as string,
    startAt: activity.get('startAt') as Date,
    endAt: activity.get('endAt') as Date | undefined,
    allDay: Boolean(activity.get('allDay')),
    location: activity.get('location') as { name?: string } | undefined,
    config: activity.get('config'),
    status: activity.get('status') as string,
  });
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a instanceof Date ? a.toISOString() : a) ===
  JSON.stringify(b instanceof Date ? b.toISOString() : b);

export function diffSnapshots(before: Snapshot, after: Snapshot) {
  const diff: Record<string, [unknown, unknown]> = {};
  for (const field of trackedFields) {
    if (!same(before[field], after[field])) {
      // The config can be large; record that it changed, not the whole thing.
      diff[field] = field === 'config' ? [null, null] : [before[field], after[field]];
    }
  }
  return diff;
}

export async function recordChange(
  Parse: ParseSdk,
  deps: CloudDeps,
  input: {
    trip: ParseObject;
    activity?: ParseObject;
    actor?: ParseUser;
    actorName?: string;
    kind: ChangeKind;
    diff?: Record<string, [unknown, unknown]>;
    activityTitle: TranslatableText;
    /**
     * Who is told, when worked out before the step changed (a deletion takes
     * its RSVP with it); otherwise the step's audience now.
     */
    audience?: ParseObject[];
    /** Those taking part are asked to confirm it: the news says so. */
    confirm?: boolean;
  },
) {
  const { trip, kind, diff = {} } = input;
  // Nobody to tell while the trip is a draft.
  if (trip.get('status') === 'draft') return;
  if (kind === 'updated' && Object.keys(diff).length === 0) return;

  const log = new Parse.Object('ChangeLog');
  log.set({
    trip,
    kind,
    diff: serializeDiff(diff),
    affects: { all: true },
    at: new Date(),
    ...(input.activity && kind !== 'deleted' ? { activity: input.activity } : {}),
    ...(input.actor ? { actor: input.actor } : {}),
    ...(input.actorName ? { actorName: input.actorName } : {}),
  });
  log.setACL(tripAcl(Parse, trip.id!));
  await log.save(null, master);

  // A cancelled step that is on again is news like the cancellation was.
  const backOn = kind === 'updated' && Array.isArray(diff.status);
  const important =
    kind === 'cancelled' ||
    kind === 'deleted' ||
    backOn ||
    Object.keys(diff).some((f) => importantFields.has(f));
  if (!important) return;

  // Only those the step concerns: for an opt-in step, everyone but those who said no.
  const members =
    input.audience ??
    (input.activity
      ? await stepAudience(Parse, trip, input.activity, 'notDeclined')
      : await travellingMembers(Parse, trip));
  // On an opt-in step the undecided hear of the change too, but only those going confirm it.
  const going =
    input.confirm && input.activity
      ? new Set((await stepAudience(Parse, trip, input.activity, 'attending')).map((m) => m.id))
      : null;
  const usersOf = (rows: ParseObject[]) =>
    rows
      .map((m) => m.get('user') as ParseUser | undefined)
      .filter((u) => u && u.id !== input.actor?.id);
  const tripTitle = trip.get('title') as TranslatableText;
  const timeZone = trip.get('timeZone') as string;
  const cancelled = kind === 'cancelled' || kind === 'deleted';
  // Before and after the change: a step tonight moved to next week is news tonight.
  const span = (i: 0 | 1) => ({
    startAt: (diff.startAt?.[i] ?? input.activity?.get('startAt')) as Date | undefined,
    endAt: (diff.endAt?.[i] ?? input.activity?.get('endAt')) as Date | undefined,
  });
  const spans = [span(0), span(1)];
  // The earliest start still ahead or under way: at night only an early step wakes the phone.
  const now = new Date();
  const ahead = spans
    .filter((s) => s.startAt && new Date(s.endAt ?? s.startAt).getTime() >= now.getTime())
    .map((s) => new Date(s.startAt!).getTime());

  const tell = (users: (ParseUser | undefined)[], confirm: boolean) =>
    notify(Parse, deps, {
      users,
      trip,
      kind: cancelled ? 'activity_cancelled' : 'activity_changed',
      urgent: touchesNextHours(spans, now),
      soon: touchesNextHours(spans, now, 48),
      ...(ahead.length ? { startsAt: new Date(Math.min(...ahead)) } : {}),
      payload: {
        activity: input.activityTitle,
        trip: tripTitle,
        tripId: trip.id,
        ...(input.activity?.id && !cancelled ? { activityId: input.activity.id } : {}),
        fields: Object.keys(diff).join(','),
        ...(confirm ? { confirm: 'yes' } : {}),
      },
      email: {
        kind: cancelled ? 'activityCancelled' : 'activityChanged',
        path: `/trips/${trip.id}${input.activity?.id && !cancelled ? `?focus=${input.activity.id}` : ''}`,
        params: (locale) => ({
          trip: pickText(tripTitle, locale),
          activity: pickText(input.activityTitle, locale),
          changes: describeDiff(diff, locale, timeZone),
          confirm: confirm ? serverMessages[locale].changes.confirm : '',
        }),
      },
    });
  if (!going) return tell(usersOf(members), false);
  await tell(usersOf(members.filter((m) => going.has(m.id))), true);
  await tell(usersOf(members.filter((m) => !going.has(m.id))), false);
}

function serializeDiff(diff: Record<string, [unknown, unknown]>) {
  return Object.fromEntries(
    Object.entries(diff).map(([k, [a, b]]) => [
      k,
      [a instanceof Date ? a.toISOString() : a, b instanceof Date ? b.toISOString() : b],
    ]),
  );
}

function describeDiff(
  diff: Record<string, [unknown, unknown]>,
  locale: Language,
  timeZone: string,
): string {
  const parts: string[] = [];
  const l = serverMessages[locale].changes;
  if (diff.status) parts.push(l.backOn);
  if (diff.startAt && diff.startAt[1] instanceof Date)
    parts.push(`${l.startAt} ${formatDateTime(diff.startAt[1], locale, timeZone)}`);
  if (diff.location) {
    const place = (diff.location[1] as { name?: string } | undefined)?.name;
    parts.push(place ? `${l.location} ${place}` : l.location);
  }
  if (diff.route) {
    const [before, after] = diff.route as [
      { from?: Place; to?: Place }?,
      { from?: Place; to?: Place }?,
    ];
    const name = (p: Place) => p?.name || p?.address;
    if (JSON.stringify(before?.from) !== JSON.stringify(after?.from))
      parts.push(name(after?.from) ? `${l.pickup} ${name(after?.from)}` : l.pickup);
    if (JSON.stringify(before?.to) !== JSON.stringify(after?.to))
      parts.push(name(after?.to) ? `${l.dropoff} ${name(after?.to)}` : l.dropoff);
  }
  if (diff.endAt && !diff.startAt) parts.push(l.endAt);
  if (diff.title) parts.push(l.title);
  return parts.join(', ');
}
