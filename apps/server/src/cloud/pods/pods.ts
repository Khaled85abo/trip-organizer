import {
  freeTimeConfigSchema,
  objectIdSchema,
  savePodInputSchema,
  type TranslatableText,
} from '@trip-organizer/shared';
import { z } from 'zod';
import { assign } from '../activities/activities';
import { isParticipant } from '../actions/actions';
import {
  assertWritable,
  keyedLock,
  master,
  type ParseObject,
  type ParseUser,
  requireUser,
  tripAccess,
  tripAcl,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { notify } from '../notify';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Pods (docs/03-activity-modules.md#6--free-time-your-own-time): anyone
 * proposes one, others join in one tap. Capacity is enforced with an atomic
 * counter on the pod; whoever does not fit goes on the waitlist, which moves
 * up when someone leaves. A member is in at most one pod per free-time block.
 */
const lock = keyedLock();

/**
 * One change at a time in a free-time block: a member who tapped two pods at
 * once had their place in one taken away before it was counted, and the count
 * stayed (S41).
 */
async function inTurn<T>(activity: ParseObject, change: () => Promise<T>): Promise<T> {
  const release = await lock(activity.id!);
  try {
    return await change();
  } finally {
    release();
  }
}

async function loadPod(Parse: ParseSdk, podId: string) {
  const pod = await new Parse.Query('Pod')
    .include('activity')
    .get(podId, master)
    .catch(() => null);
  if (!pod) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Pod not found.');
  return pod;
}

/**
 * Adds a member to a pod: in if there is room, otherwise on the waitlist. The
 * row is saved first, under the database's one-pod-per-block index, and only
 * then counted: a join that lost a race used to count a place it never took,
 * until the pod looked full with nobody in it (docs/plans/security-review-2.md, S41).
 * Throws DUPLICATE_VALUE if the member already has a place in the block.
 */
async function addToPod(Parse: ParseSdk, pod: ParseObject, member: ParseObject) {
  const row = new Parse.Object('PodMember');
  row.set({
    pod,
    trip: pod.get('trip'),
    activity: pod.get('activity'),
    tripMember: member,
    status: 'joining',
  });
  row.setACL(tripAcl(Parse, (pod.get('trip') as ParseObject).id!));
  await row.save(null, master);
  const capacity = pod.get('capacity') as number | undefined;
  pod.increment('inCount');
  await pod.save(null, master);
  if (capacity && (pod.get('inCount') as number) > capacity) {
    pod.increment('inCount', -1);
    await pod.save(null, master);
    const waiting = await new Parse.Query('PodMember')
      .equalTo('pod', pod)
      .equalTo('status', 'waitlist')
      .count(master);
    row.set({ status: 'waitlist', position: waiting + 1 });
  } else {
    row.set({ status: 'in' });
  }
  try {
    await row.save(null, master);
  } catch (err) {
    // The row went meanwhile (another join or a leave removed it): give the place back.
    if (row.get('status') === 'in') {
      pod.increment('inCount', -1);
      await pod.save(null, master);
    }
    throw err;
  }
  return row;
}

/** Removes a member's row, as it is when its turn comes. */
export async function removeFromPod(Parse: ParseSdk, deps: CloudDeps, row: ParseObject) {
  await inTurn(row.get('activity') as ParseObject, async () => {
    const now = await new Parse.Query('PodMember').equalTo('objectId', row.id!).first(master);
    if (now) await giveUpPlace(Parse, deps, now);
  });
}

/** In turn: the row goes, and if they were in, the first on the waitlist moves up. */
async function giveUpPlace(Parse: ParseSdk, deps: CloudDeps, row: ParseObject) {
  const pod = await (row.get('pod') as ParseObject).fetch(master);
  const wasIn = row.get('status') === 'in';
  await row.destroy(master);
  if (!wasIn) return;
  pod.increment('inCount', -1);
  await pod.save(null, master);
  const next = await new Parse.Query('PodMember')
    .equalTo('pod', pod)
    .equalTo('status', 'waitlist')
    .ascending('position')
    .include('tripMember')
    .first(master);
  if (!next) return;
  pod.increment('inCount');
  await pod.save(null, master);
  next.set('status', 'in');
  next.unset('position');
  await next.save(null, master);
  const trip = await (pod.get('trip') as ParseObject).fetch(master);
  await notify(Parse, deps, {
    users: [(next.get('tripMember') as ParseObject).get('user') as ParseUser],
    trip,
    kind: 'pod_promoted',
    payload: {
      pod: pod.get('title') as string,
      trip: trip.get('title') as TranslatableText,
      tripId: trip.id,
      activityId: (pod.get('activity') as ParseObject).id,
    },
  });
}

/** The member's current row in any pod of this free-time block. */
async function currentRow(Parse: ParseSdk, activity: ParseObject, member: ParseObject) {
  return new Parse.Query('PodMember')
    .equalTo('activity', activity)
    .equalTo('tripMember', member)
    .first(master);
}

export function registerPods(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('savePod', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(savePodInputSchema, request.params);
    const activity = await new Parse.Query('Activity')
      .get(input.activityId, master)
      .catch(() => null);
    if (!activity || activity.get('type') !== 'free_time')
      throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Free time not found.');
    const access = await tripAccess(Parse, (activity.get('trip') as ParseObject).id!, user);
    assertWritable(access.trip);
    const config = freeTimeConfigSchema.parse(activity.get('config'));
    if (!access.isOrganizer && !config.memberPods)
      throw forbidden('Only organizers create pods here.');
    if (!(await isParticipant(Parse, activity, access.member))) throw invalid('NOT_PARTICIPANT');

    let pod: ParseObject;
    if (input.podId) {
      pod = await loadPod(Parse, input.podId);
      const mine = (pod.get('createdBy') as ParseObject).id === access.member.id;
      if ((pod.get('activity') as ParseObject).id !== activity.id || (!mine && !access.isOrganizer))
        throw forbidden('Only the pod creator or an organizer can edit it.');
      const inCount = (pod.get('inCount') as number) ?? 0;
      if (input.capacity && input.capacity < inCount)
        throw invalid(`capacity: ${inCount} people are already in`);
    } else {
      pod = new Parse.Object('Pod');
      pod.set({
        trip: access.trip,
        activity,
        createdBy: access.member,
        leader: access.member,
        inCount: 0,
      });
      pod.setACL(tripAcl(Parse, access.trip.id!));
    }
    pod.set({ title: input.title });
    assign(pod, 'emoji', input.emoji);
    assign(pod, 'description', input.description);
    assign(pod, 'startAt', input.startAt ? new Date(input.startAt) : undefined);
    assign(pod, 'meetingPoint', input.meetingPoint ? { text: input.meetingPoint } : undefined);
    assign(pod, 'capacity', input.capacity);
    assign(pod, 'fromSuggestion', input.fromSuggestion);
    await pod.save(null, master);

    // The creator joins their own pod, leaving any other pod in this block.
    if (!input.podId)
      await inTurn(activity, async () => {
        const previous = await currentRow(Parse, activity, access.member);
        if (previous) await giveUpPlace(Parse, deps, previous);
        await addToPod(Parse, pod, access.member);
      });
    return { podId: pod.id };
  });

  Parse.Cloud.define('joinPod', async (request) => {
    const user = requireUser(Parse, request.user);
    const { podId } = parseInput(z.object({ podId: objectIdSchema }), request.params);
    const pod = await loadPod(Parse, podId);
    const activity = pod.get('activity') as ParseObject;
    const access = await tripAccess(Parse, (pod.get('trip') as ParseObject).id!, user);
    assertWritable(access.trip);
    if (!(await isParticipant(Parse, activity, access.member))) throw invalid('NOT_PARTICIPANT');
    return inTurn(activity, async () => {
      const previous = await currentRow(Parse, activity, access.member);
      if (previous && (previous.get('pod') as ParseObject).id === pod.id) {
        return { status: previous.get('status') as string };
      }
      // It may have been removed while others were served.
      await loadPod(Parse, podId);
      if (previous) await giveUpPlace(Parse, deps, previous);
      try {
        const row = await addToPod(Parse, pod, access.member);
        return { status: row.get('status') as string };
      } catch (err) {
        // A join at the same moment on another server won: answer with where the member is now.
        const code = (err as { code?: number }).code;
        if (code !== Parse.Error.DUPLICATE_VALUE && code !== Parse.Error.OBJECT_NOT_FOUND)
          throw err;
        const now = await currentRow(Parse, activity, access.member);
        return { status: (now?.get('status') as string | undefined) ?? 'none' };
      }
    });
  });

  Parse.Cloud.define('leavePod', async (request) => {
    const user = requireUser(Parse, request.user);
    const { podId } = parseInput(z.object({ podId: objectIdSchema }), request.params);
    const pod = await loadPod(Parse, podId);
    const access = await tripAccess(Parse, (pod.get('trip') as ParseObject).id!, user);
    assertWritable(access.trip);
    const row = await new Parse.Query('PodMember')
      .equalTo('pod', pod)
      .equalTo('tripMember', access.member)
      .first(master);
    if (row) await removeFromPod(Parse, deps, row);
    return { left: Boolean(row) };
  });

  Parse.Cloud.define('deletePod', async (request) => {
    const user = requireUser(Parse, request.user);
    const { podId } = parseInput(z.object({ podId: objectIdSchema }), request.params);
    const pod = await loadPod(Parse, podId);
    const access = await tripAccess(Parse, (pod.get('trip') as ParseObject).id!, user);
    assertWritable(access.trip);
    const mine = (pod.get('createdBy') as ParseObject).id === access.member.id;
    if (!mine && !access.isOrganizer)
      throw forbidden('Only the pod creator or an organizer can remove it.');
    await inTurn(pod.get('activity') as ParseObject, async () => {
      const rows = await new Parse.Query('PodMember').equalTo('pod', pod).limit(1000).find(master);
      await Parse.Object.destroyAll(rows, master);
      await pod.destroy(master);
    });
    return { deleted: true };
  });
}
