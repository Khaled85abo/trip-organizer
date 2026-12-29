import {
  canSitOut,
  moodTripInputSchema,
  skipStepInputSchema,
  touchesNextHours,
  utcToZonedDate,
  type TranslatableText,
} from '@trip-organizer/shared';
import { joinsStep, stopDriving } from '../actions/actions';
import { healthPurgeAt } from '../companions/mealCheck';
import {
  assertWritable,
  audit,
  findAll,
  firstNameOf,
  keyedLock,
  master,
  memberPrivateAcl,
  organizerAccess,
  organizerUsers,
  requireUser,
  tripAccess,
  type ParseObject,
} from '../context';
import { invalid, parseInput } from '../errors';
import { activityOfTrip } from '../media/photos';
import { notify } from '../notify';
import type { CloudDeps, ParseSdk } from '../types';

const startOf = (step: ParseObject) => step.get('startAt') as Date;
const spanOf = (step: ParseObject) => ({
  startAt: startOf(step),
  endAt: (step.get('endAt') as Date | undefined) ?? null,
  status: step.get('status') as string,
});

/**
 * Not today (docs/plans/quiet-helpers.md, section 2): a member sits a step
 * out, or everything they still have that day, and can come back. What they
 * chose is kept. Everyone who counts people reads the same rows
 * (`skippersOf`, `skippedSteps` in ../context). Organizers hear who and what,
 * never why: the reason is read on the dashboard, and the read is audited.
 */
export function registerSitOut(Parse: ParseSdk, deps: CloudDeps) {
  const lock = keyedLock();

  Parse.Cloud.define('skipStep', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(skipStepInputSchema, request.params);
    const access = await tripAccess(Parse, input.tripId, user);
    const { trip, member } = access;
    assertWritable(trip);
    const step = (await activityOfTrip(Parse, input.tripId, input.activityId))!;
    // The trip's health data is gone, and with it why anyone sat out.
    if (!canSitOut(spanOf(step)) || trip.get('purgedAt')) throw invalid('STEP_OVER');
    if (!(await joinsStep(Parse, step, member))) throw invalid('NOT_PARTICIPANT');

    const release = await lock(member.id!);
    try {
      const steps = [step];
      if (input.restOfDay) {
        const timeZone = trip.get('timeZone') as string;
        const day = utcToZonedDate(startOf(step), timeZone);
        const others = await new Parse.Query('Activity')
          .equalTo('trip', trip)
          .greaterThan('startAt', startOf(step))
          .lessThan('startAt', new Date(startOf(step).getTime() + 26 * 3_600_000))
          .ascending('startAt')
          .limit(200)
          .find(master);
        for (const other of others)
          if (
            utcToZonedDate(startOf(other), timeZone) === day &&
            canSitOut(spanOf(other)) &&
            (await joinsStep(Parse, other, member))
          )
            steps.push(other);
      }
      const existing = await new Parse.Query('StepSkip')
        .equalTo('tripMember', member)
        .containedIn('activity', steps)
        .limit(1000)
        .find(master);
      const rowOf = new Map(existing.map((r) => [(r.get('activity') as ParseObject).id, r]));

      if (!input.skip) {
        await Parse.Object.destroyAll(existing, master);
      } else {
        const rows = steps.map((s) => {
          const row = rowOf.get(s.id!) ?? new Parse.Object('StepSkip');
          row.set({
            trip,
            activity: s,
            tripMember: member,
            at: new Date(),
            purgeAt: healthPurgeAt(trip),
          });
          if (input.reason) row.set('reason', input.reason);
          else row.unset('reason');
          row.setACL(memberPrivateAcl(Parse, trip.id!, user));
          return row;
        });
        await Parse.Object.saveAll(rows, master);
      }
      // What changed, not what was asked: tapping twice tells nobody twice.
      const changed = steps.filter((s) => rowOf.has(s.id!) !== input.skip);
      if (input.skip)
        for (const s of changed)
          if (s.get('type') === 'transport') await stopDriving(Parse, deps, s, member);

      if (changed.length) {
        const first = changed[0]!;
        await notify(Parse, deps, {
          users: (await organizerUsers(Parse, trip)).filter((u) => u.id !== user.id),
          trip,
          kind: 'sits_out',
          urgent: touchesNextHours(changed.map(spanOf)),
          startsAt: startOf(first),
          payload: {
            name: firstNameOf(member),
            memberId: member.id,
            scope: !input.skip ? 'back' : changed.length > 1 ? 'day' : 'step',
            activity: first.get('title') as TranslatableText,
            activityId: first.id,
          },
        });
      }
      return { skipped: input.skip, steps: steps.map((s) => s.id!) };
    } finally {
      release();
    }
  });

  /** Who sits out what is still to come, with why: organizers only, and audited like other health data. */
  Parse.Cloud.define('sittingOut', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(moodTripInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const rows = await findAll(
      new Parse.Query('StepSkip').equalTo('trip', trip).include(['activity', 'tripMember']),
    );
    const coming = rows.filter((r) => {
      const step = r.get('activity') as ParseObject | undefined;
      return step?.get('startAt') && r.get('tripMember') && canSitOut(spanOf(step));
    });
    if (coming.some((r) => r.get('reason')))
      await audit(Parse, {
        trip,
        actorType: 'user',
        actor: user.id,
        action: 'private.read',
        target: 'sittingOut',
      });
    return coming
      .map((r) => {
        const step = r.get('activity') as ParseObject;
        const who = r.get('tripMember') as ParseObject;
        return {
          id: r.id!,
          memberId: who.id!,
          name: (who.get('displayName') as string | undefined) ?? firstNameOf(who),
          activityId: step.id!,
          title: step.get('title') as TranslatableText,
          startAt: startOf(step).toISOString(),
          reason: (r.get('reason') as string | undefined) ?? null,
        };
      })
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
  });
}
