import {
  earlierInputSchema,
  placeOfStep,
  saveStepNoteInputSchema,
  type StepNote,
  type TranslatableText,
} from '@trip-organizer/shared';
import {
  findAll,
  master,
  objectAccess,
  organizerAccess,
  requireUser,
  type ParseObject,
} from '../context';
import { invalid, parseInput } from '../errors';
import type { ParseSdk } from '../types';
import { earlierTrips } from './trips';

/**
 * Notes for next time (docs/plans/close-at-hand.md, section 6): what organizers
 * want to remember about a step, once it has begun. The next step planned at
 * the same place shows it; which place is the same is the phone's to work out,
 * while the organizer picks one.
 */
export function registerStepNotes(Parse: ParseSdk) {
  Parse.Cloud.define('saveStepNote', async (request) => {
    const user = requireUser(Parse, request.user);
    const { activityId, text } = parseInput(saveStepNoteInputSchema, request.params);
    const {
      trip,
      isOrganizer,
      object: activity,
    } = await objectAccess(Parse, 'Activity', activityId, user);
    if (!isOrganizer) throw new Parse.Error(Parse.Error.OPERATION_FORBIDDEN, 'Organizers only.');
    // An archived trip takes them too: that is when there is time to look back.
    if (+(activity.get('startAt') as Date) > Date.now())
      throw invalid('The step has not begun yet.');
    const find = () => new Parse.Query('StepNote').equalTo('activity', activity).first(master);
    let note = await find();
    if (!text) {
      await note?.destroy(master);
      return { saved: true };
    }
    note ??= new Parse.Object('StepNote', { trip, activity });
    note.setACL(new Parse.ACL());
    try {
      await note.save({ text }, master);
    } catch (err) {
      // Another organizer wrote the first one a moment ago.
      if ((err as { code?: number }).code !== Parse.Error.DUPLICATE_VALUE) throw err;
      await (await find())?.save({ text }, master);
    }
    return { saved: true };
  });

  Parse.Cloud.define('notesFromBefore', async (request): Promise<StepNote[]> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(earlierInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const trips = await earlierTrips(Parse, user, trip);
    const notes = await findAll(
      new Parse.Query('StepNote').containedIn('trip', [trip, ...trips]).include('activity'),
    );
    const titles = new Map(trips.map((t) => [t.id!, t.get('title') as TranslatableText]));
    return notes.flatMap((note) => {
      const activity = note.get('activity') as ParseObject | undefined;
      const startAt = activity?.get('startAt') as Date | undefined;
      if (!activity || !startAt) return [];
      return {
        activityId: activity.id!,
        text: note.get('text') as string,
        at: startAt.toISOString(),
        title: activity.get('title') as TranslatableText,
        trip: titles.get((note.get('trip') as ParseObject).id!) ?? null,
        place: placeOfStep({
          type: activity.get('type') as string,
          location: activity.get('location') as Parameters<typeof placeOfStep>[0]['location'],
          config: activity.get('config'),
        }),
      };
    });
  });
}
