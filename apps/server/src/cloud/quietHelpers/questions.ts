import {
  MAX_TRIP_QUESTIONS,
  saveTripQuestionInputSchema,
  tripQuestionIdInputSchema,
} from '@trip-organizer/shared';
import {
  assertWritable,
  master,
  objectAccess,
  organizerAccess,
  requireUser,
  tripAcl,
  type ParseObject,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { activityOfTrip } from '../media/photos';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Answer once (docs/plans/quiet-helpers.md, section 3): the trip's questions,
 * written by organizers and read by everyone on the trip. Nothing here says
 * who asked: a question made from the private line keeps no link to it.
 */
export function registerQuestions(Parse: ParseSdk, _deps: CloudDeps) {
  Parse.Cloud.define('saveTripQuestion', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveTripQuestionInputSchema, request.params);
    const { trip, member } = await organizerAccess(Parse, input.tripId, user);
    assertWritable(trip);
    const activity = await activityOfTrip(Parse, trip.id!, input.activityId);
    const notFound = () => new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Question not found.');
    let row: ParseObject;
    if (input.questionId) {
      row = await new Parse.Query('TripQuestion').get(input.questionId, master).catch(() => {
        throw notFound();
      });
      if ((row.get('trip') as ParseObject).id !== trip.id) throw notFound();
    } else {
      const count = await new Parse.Query('TripQuestion').equalTo('trip', trip).count(master);
      if (count >= MAX_TRIP_QUESTIONS) throw invalid('TOO_MANY_QUESTIONS');
      row = new Parse.Object('TripQuestion');
      row.set({ trip, createdBy: member });
      row.setACL(tripAcl(Parse, trip.id!));
    }
    row.set({ question: input.question, answer: input.answer });
    if (activity) row.set('activity', activity);
    else row.unset('activity');
    await row.save(null, master);
    return { questionId: row.id };
  });

  Parse.Cloud.define('deleteTripQuestion', async (request) => {
    const user = requireUser(Parse, request.user);
    const { questionId } = parseInput(tripQuestionIdInputSchema, request.params);
    const { object, isOrganizer, trip } = await objectAccess(
      Parse,
      'TripQuestion',
      questionId,
      user,
    );
    if (!isOrganizer) throw forbidden('Only organizers can remove questions.');
    assertWritable(trip);
    await object.destroy(master);
    return { deleted: true };
  });
}
