import type { Db } from 'mongodb';
import { sendAwayPushes } from '../delivery/away';
import { sendDueDigests } from '../delivery/digests';
import {
  ARCHIVE_AFTER_DAYS,
  appliesTo,
  getModule,
  joinedOptInActivities,
  mealConfigSchema,
  pickText,
  rsvpValueSchema,
  transportConfigSchema,
  validateMealChoice,
  validateTravelChoice,
  type ActionState,
  type MealChoice,
  type ModuleType,
  type TravelChoice,
  type ResponseState,
  type TranslatableText,
  type TripSettings,
} from '@trip-organizer/shared';
import { formatDateTime } from '../email/templates';
import {
  audit,
  findAll,
  master,
  memberPrivateAcl,
  skippedSteps,
  travellingMembers,
  type ParseObject,
  type ParseUser,
} from '../cloud/context';
import { purgeAbandonedUploads, retryFileDeletions } from '../cloud/files/files';
import { purgeReceipts } from '../cloud/company/receipts';
import { expireOldSessions } from '../cloud/users/sessions';
import { rememberTrips } from '../cloud/moments/capsule';
import { forgetWifi } from '../cloud/trips/archive';
import { notify } from '../cloud/notify';
import { purgeHome, sendHomeMail } from './homeMail';
import { transcodeVideos, verifyMedia } from './mediaJobs';
import type { CloudDeps, ParseSdk } from '../cloud/types';

/**
 * Background jobs (docs/06-architecture.md#background-worker). Each is
 * idempotent and safe to run on several workers at once: reminders are
 * claimed atomically with a lease, fallbacks rely on the unique
 * (action, subject) index, and purges only clear data.
 */
const DAY = 24 * 3600_000;
const LEASE_MS = 5 * 60_000;
const MAX_ATTEMPTS = 3;

export interface JobContext {
  Parse: ParseSdk;
  deps: CloudDeps;
  db: Db;
}

function stateOf(action: ParseObject): ActionState {
  return {
    id: action.id!,
    ...(action.get('activity') ? { activityId: (action.get('activity') as ParseObject).id! } : {}),
    kind: action.get('kind'),
    required: Boolean(action.get('required')),
    audience: ((action.get('audience') as { type?: string })?.type ??
      'everyone') as ActionState['audience'],
    ...(action.get('moduleKey') ? { moduleKey: action.get('moduleKey') as string } : {}),
  };
}

/** Travelling members an action applies to who have not answered it. */
export async function membersMissing(Parse: ParseSdk, action: ParseObject) {
  const trip = action.get('trip') as ParseObject;
  const [members, tripActions, responses, skips] = await Promise.all([
    travellingMembers(Parse, trip),
    new Parse.Query('Action').equalTo('trip', trip).limit(1000).find(master),
    new Parse.Query('ActionResponse').equalTo('trip', trip).limit(50_000).find(master),
    skippedSteps(Parse, trip),
  ]);
  const states = tripActions.map(stateOf);
  const target = stateOf(action);
  const byMember = new Map<string, ResponseState[]>();
  for (const r of responses) {
    const id = (r.get('subject') as ParseObject).id!;
    byMember.set(id, [
      ...(byMember.get(id) ?? []),
      {
        actionId: (r.get('action') as ParseObject).id!,
        status: r.get('status'),
        value: r.get('value'),
      },
    ]);
  }
  return members.filter((m) => {
    const mine = byMember.get(m.id!) ?? [];
    return (
      appliesTo(target, joinedOptInActivities(states, mine)) &&
      // Sitting the step out (docs/plans/quiet-helpers.md): no reminder, no default choice.
      !skips.has(m.id!, target.activityId) &&
      !mine.some((r) => r.actionId === target.id)
    );
  });
}

/**
 * Claims one due reminder atomically, so two workers never send the same one.
 * The lease runs from the moment of the claim: measured from the start of a
 * long tick, a late claim's lease had already run out, and a second worker
 * sent the reminder again (docs/plans/security-review-2.md, S49).
 */
async function claimReminder(db: Db, now: Date) {
  const claimedAt = new Date(Math.max(now.getTime(), Date.now()));
  return db.collection('ScheduledReminder').findOneAndUpdate(
    {
      $or: [
        { status: 'pending', sendAt: { $lte: now } },
        { status: 'sending', leaseUntil: { $lt: claimedAt } },
      ],
    },
    {
      $set: {
        status: 'sending',
        leaseUntil: new Date(claimedAt.getTime() + LEASE_MS),
        _updated_at: claimedAt,
      },
      $inc: { attempts: 1 },
    },
    { sort: { sendAt: 1 }, returnDocument: 'after' },
  );
}

export async function sendDueReminders({ Parse, deps, db }: JobContext, now = new Date()) {
  let sent = 0;
  for (let i = 0; i < 100; i++) {
    const claimed = await claimReminder(db, now);
    if (!claimed) break;
    const reminder = Parse.Object.extend('ScheduledReminder').createWithoutData(
      claimed._id as unknown as string,
    ) as ParseObject;
    try {
      const actionId = (claimed._p_action as string | undefined)?.split('$')[1];
      const action = actionId
        ? await new Parse.Query('Action').include('activity').include('trip').get(actionId, master)
        : null;
      if (action && !action.get('closedAt')) {
        const trip = action.get('trip') as ParseObject;
        const activity = action.get('activity') as ParseObject | undefined;
        const missing = await membersMissing(Parse, action);
        const tripTitle = trip.get('title') as TranslatableText;
        const label =
          (action.get('title') as TranslatableText | undefined) ??
          (activity?.get('title') as TranslatableText | undefined) ??
          tripTitle;
        const deadline = action.get('deadline') as Date;
        await notify(Parse, deps, {
          users: missing.map((m) => m.get('user') as ParseUser),
          trip,
          kind: 'action_reminder',
          payload: {
            action: label,
            trip: tripTitle,
            tripId: trip.id,
            deadline: deadline.toISOString(),
            ...(activity ? { activityId: activity.id } : {}),
          },
          email: {
            kind: 'reminder',
            path: `/trips/${trip.id}${activity ? `?focus=${activity.id}` : '/todo'}`,
            params: (locale) => ({
              action: pickText(label, locale),
              trip: pickText(tripTitle, locale),
              deadline: formatDateTime(deadline, locale, trip.get('timeZone') as string),
            }),
          },
        });
        sent += missing.length;
      }
      reminder.set('status', 'sent');
      await reminder.save(null, master);
    } catch (err) {
      deps.logger.error({ err: (err as Error).message }, 'Reminder failed');
      const attempts = (claimed.attempts as number) ?? MAX_ATTEMPTS;
      reminder.set('status', attempts >= MAX_ATTEMPTS ? 'failed' : 'pending');
      await reminder.save(null, master).catch(() => undefined);
    }
  }
  return { sent };
}

/**
 * The default a `choose` action gives members who did not choose, checked
 * against the activity as it is now: a default that no longer fits the menu
 * or the offered ways is not applied.
 */
function defaultChoiceFor(activity: ParseObject, defaultValue: unknown) {
  const type = activity.get('type') as ModuleType;
  const spec = getModule(type).choice;
  const parsed = spec?.schema.safeParse(defaultValue);
  if (!spec || !parsed?.success) return null;
  const value = parsed.data as Record<string, unknown>;
  const config = activity.get('config');
  const problem =
    type === 'meal'
      ? validateMealChoice(mealConfigSchema.parse(config), value as MealChoice)
      : type === 'transport'
        ? validateTravelChoice(transportConfigSchema.parse(config), value as TravelChoice)
        : 'No default for this module';
  return problem ? null : { kind: spec.kind, value };
}

/** Gives each member who did not choose the default: a real choice the kitchen counts, marked as defaulted. */
async function applyDefaultChoices(
  Parse: ParseSdk,
  action: ParseObject,
  missing: ParseObject[],
  defaultValue: unknown,
  now: Date,
) {
  const ref = action.get('activity') as ParseObject | undefined;
  const activity = ref ? await ref.fetch(master).catch(() => null) : null;
  if (!activity || activity.get('status') === 'cancelled') return 0;
  const choice = defaultChoiceFor(activity, defaultValue);
  if (!choice) return 0;
  const trip = action.get('trip') as ParseObject;
  let applied = 0;
  for (const member of missing) {
    const acl = memberPrivateAcl(Parse, trip.id!, member.get('user') as ParseUser | undefined);
    const existing = await new Parse.Query('Choice')
      .equalTo('activity', activity)
      .equalTo('tripMember', member)
      .equalTo('kind', choice.kind)
      .first(master);
    const row = existing ?? new Parse.Object('Choice');
    if (!existing) {
      row.set({ activity, trip, tripMember: member, kind: choice.kind, value: choice.value });
      row.setACL(acl);
      // The unique (activity, member, kind) index makes a second worker's save fail harmlessly.
      const saved = await row.save(null, master).then(
        () => true,
        () => false,
      );
      if (!saved) continue;
    }
    const response = new Parse.Object('ActionResponse');
    response.set({
      action,
      trip,
      subject: member,
      status: 'defaulted',
      value: { choiceId: row.id },
      at: now,
    });
    response.setACL(acl);
    await response
      .save(null, master)
      .then(() => (applied += 1))
      .catch(() => undefined);
  }
  return applied;
}

/**
 * At a deadline: apply the action's fallback to everyone who has not answered
 * (keep open, decline, or a default answer), lock the activity's choices, and
 * close the action (docs/03-activity-modules.md#actions-what-a-point-asks-of-you).
 */
export async function applyDeadlineFallbacks({ Parse }: JobContext, now = new Date()) {
  const due = await new Parse.Query('Action')
    .lessThanOrEqualTo('deadline', now)
    .doesNotExist('closedAt')
    .limit(100)
    .find(master);
  let applied = 0;
  for (const action of due) {
    const fallback = (action.get('fallback') ?? { type: 'keep_open' }) as {
      type: string;
      defaultValue?: unknown;
    };
    const trip = action.get('trip') as ParseObject;
    if (fallback.type === 'default' && action.get('kind') === 'choose') {
      const missing = await membersMissing(Parse, action);
      applied += await applyDefaultChoices(Parse, action, missing, fallback.defaultValue, now);
    } else if (fallback.type === 'decline' || fallback.type === 'default') {
      const missing = await membersMissing(Parse, action);
      const isRsvp = action.get('kind') === 'rsvp';
      const value =
        fallback.type === 'default'
          ? (rsvpValueSchema.safeParse(fallback.defaultValue).data ?? null)
          : isRsvp
            ? { answer: 'no' }
            : {};
      if (value) {
        for (const member of missing) {
          const response = new Parse.Object('ActionResponse');
          response.set({
            action,
            trip,
            subject: member,
            status: fallback.type === 'default' ? 'defaulted' : 'declined',
            value,
            at: now,
          });
          response.setACL(
            memberPrivateAcl(Parse, trip.id!, member.get('user') as ParseUser | undefined),
          );
          // The unique (action, subject) index makes a second worker's save fail harmlessly.
          await response
            .save(null, master)
            .then(() => (applied += 1))
            .catch(() => undefined);
        }
      }
    }
    const activity = action.get('activity') as ParseObject | undefined;
    if (activity && action.get('kind') === 'choose') {
      const choices = await new Parse.Query('Choice')
        .equalTo('activity', activity)
        .doesNotExist('lockedAt')
        .limit(10_000)
        .find(master);
      for (const c of choices) c.set('lockedAt', now);
      await Parse.Object.saveAll(choices, master);
    }
    action.set('closedAt', now);
    await action.save(null, master);
  }
  return { closed: due.length, applied };
}

/**
 * Planning → Live at the start, Live → Wrapped after the last day, Wrapped →
 * Archived 14 days after it (docs/04-features.md#archive-and-memories), or 14
 * days after an organizer reopened it. Archived trips are never deleted.
 */
export async function advanceTripStatuses({ Parse }: JobContext, now = new Date()) {
  const changes: Record<string, number> = {};
  const move = async (
    from: string,
    field: 'startDate' | 'endDate',
    offsetMs: number,
    to: string,
  ) => {
    const trips = await new Parse.Query('Trip')
      .equalTo('status', from)
      .lessThanOrEqualTo(field, new Date(now.getTime() - offsetMs))
      .limit(500)
      .find(master);
    for (const trip of trips) trip.set('status', to);
    await Parse.Object.saveAll(trips, master);
    changes[to] = trips.length;
  };
  await move('planning', 'startDate', 0, 'live');
  await move('live', 'endDate', DAY, 'wrapped');
  const wrapped = await new Parse.Query('Trip')
    .equalTo('status', 'wrapped')
    .lessThanOrEqualTo('endDate', new Date(now.getTime() - DAY - ARCHIVE_AFTER_DAYS * DAY))
    .limit(500)
    .find(master);
  const due = wrapped.filter((trip) => {
    const reopened = trip.get('reopenedAt') as Date | undefined;
    return !reopened || reopened.getTime() <= now.getTime() - ARCHIVE_AFTER_DAYS * DAY;
  });
  for (const trip of due) trip.set({ status: 'archived', archivedAt: now });
  await Parse.Object.saveAll(due, master);
  await forgetWifi(Parse, due);
  changes.archived = due.length;
  return changes;
}

/**
 * The retention purge (docs/08-privacy-and-security.md#retention): health
 * snapshots, emergency contacts and meal checks are cleared N days after the trip ends
 * (default 30, organizers choose 0–90). The member's own profile is untouched.
 */
export async function purgeHealthData({ Parse }: JobContext, now = new Date()) {
  const ended = await new Parse.Query('Trip')
    .lessThanOrEqualTo('endDate', new Date(now.getTime() - DAY))
    .doesNotExist('purgedAt')
    .limit(200)
    .find(master);
  let purged = 0;
  for (const trip of ended) {
    const settings = (trip.get('settings') ?? {}) as Partial<TripSettings>;
    const days = settings.retentionDays ?? 30;
    // The trip's last day ends at endDate + 1 day.
    const due = (trip.get('endDate') as Date).getTime() + DAY + days * DAY;
    if (due > now.getTime()) continue;
    const members = await new Parse.Query('TripMember')
      .equalTo('trip', trip)
      .limit(1000)
      .find(master);
    const rows = await new Parse.Query('TripMemberPrivate')
      .containedIn('tripMember', members)
      .limit(1000)
      .find(master);
    for (const row of rows) {
      row.unset('profileSnapshot');
      row.unset('emergencyContact');
    }
    await Parse.Object.saveAll(rows, master);
    // Meal checks' lines are health data too (docs/plans/day-companions.md, section 2).
    // and so may be why someone sat a step out (docs/plans/quiet-helpers.md, section 2).
    // Whose meal was kept may say what they believe (docs/plans/shared-moments.md, section 4);
    // the trip's big screens went dark long ago, and venues' answers have done their work.
    for (const className of [
      'MealCheck',
      'StepSkip',
      'MealKeep',
      'BigScreen',
      'VenueAsk',
      'VenueRequest',
      'TripTag',
      'RollCall',
    ]) {
      const rows = await findAll(new Parse.Query(className).equalTo('trip', trip));
      if (rows.length) await Parse.Object.destroyAll(rows, master);
    }
    trip.set('purgedAt', now);
    await trip.save(null, master);
    await audit(Parse, {
      trip,
      actorType: 'system',
      action: 'purge',
      target: `${rows.length} snapshots`,
    });
    purged += 1;
  }
  return { purged };
}

/**
 * Every job, or one group of them (`WORKER_JOBS`): `core` for reminders,
 * deadlines, statuses and purges; `media` for video conversion and the media
 * integrity check, which can take minutes and more CPU.
 */
export async function runAllJobs(ctx: JobContext, now = new Date()) {
  const which = ctx.deps.config.WORKER_JOBS;
  return {
    ...(which !== 'media'
      ? {
          reminders: await sendDueReminders(ctx, now),
          fallbacks: await applyDeadlineFallbacks(ctx, now),
          statuses: await advanceTripStatuses(ctx, now),
          purge: await purgeHealthData(ctx, now),
          // Ninety days after a trip is archived (docs/plans/in-good-company.md, D12).
          receipts: await purgeReceipts(ctx.Parse, ctx.deps, now),
          // The first anniversary, and the time capsule that opens on it.
          anniversaries: await rememberTrips(ctx, now),
          uploads: await purgeAbandonedUploads(ctx.Parse, ctx.deps, now),
          fileDeletions: await retryFileDeletions(ctx.Parse, ctx.deps, now),
          sessions: await expireOldSessions(ctx.Parse, ctx.deps, now),
          // Emails that waited (D11) and the morning push after quiet hours (D12).
          digests: await sendDueDigests(ctx, now),
          away: await sendAwayPushes(ctx, now),
          // People at home: a journey about to begin, and an arrival (docs/plans/people-at-home.md).
          atHome: await sendHomeMail(ctx, now),
          atHomeOver: await purgeHome(ctx, now),
        }
      : {}),
    ...(which !== 'core'
      ? {
          videos: await transcodeVideos(ctx, now),
          verify: await verifyMedia(ctx, now),
        }
      : {}),
  };
}
