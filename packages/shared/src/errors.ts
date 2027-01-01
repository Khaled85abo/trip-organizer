/**
 * Stable reasons Cloud functions give for refusing an ordinary request, so the
 * app can explain them in the member's language. Sent as the Parse error
 * message with code 142 (validation error).
 */
export const businessErrors = [
  'DEADLINE_PASSED',
  'FULL',
  'NOT_PARTICIPANT',
  'CANCELLED',
  'INVITATION_INVALID',
  'INVITATION_EXPIRED',
  'INVITATION_USED',
  'PIN_REQUIRED',
  'PIN_INVALID',
  'LINK_LOCKED',
  'LINK_INVALID',
  'NUDGED_RECENTLY',
  // Sign-in codes: wrong code; expired or used up (ask for a new one); too many sent.
  'CODE_INVALID',
  'CODE_EXPIRED',
  'TOO_MANY_CODES',
  // Help requests: location updates after sharing ended or the request was closed.
  'SHARING_ENDED',
  // An archived trip keeps its memories (photos, videos) but takes no new plans, answers or locations.
  'TRIP_ARCHIVED',
  // A weather scene set still shown on a trip cannot be deleted.
  'SCENE_SET_IN_USE',
  // A chat message keeps every earlier version, so the number of edits is limited.
  'TOO_MANY_EDITS',
  // The meal check opens when the meal starts and closes three days after it.
  'MEAL_CHECK_CLOSED',
  // A shared packing item someone else already brings, or one list that is full.
  'ALREADY_CLAIMED',
  'TOO_MANY_ITEMS',
  // One safety check is open per trip at a time; answers only while it is open.
  'SAFETY_CHECK_OPEN',
  'SAFETY_CHECK_CLOSED',
  // A passport stamp only during its step; the passport and postcards can be off for a trip.
  'STAMP_NOT_NOW',
  'PASSPORT_OFF',
  'POSTCARDS_OFF',
  'TOO_MANY_POSTCARDS',
  // People at home: off for this trip; as many links or journeys as one may have; a tap that
  // comes before the journey or long after it.
  'AT_HOME_OFF',
  'TOO_MANY_HOME_LINKS',
  'TOO_MANY_JOURNEYS',
  'TOO_MANY_HOME_EMAILS',
  'LEG_NOT_NOW',
  // Sitting out: only a step that is not over; one *How are you holding up?* a day, answered while open.
  'STEP_OVER',
  'MOOD_ASKED',
  'MOOD_CLOSED',
  // The trip's list of questions is full.
  'TOO_MANY_QUESTIONS',
  // The group's map: off for this trip, or full (for the member or the trip).
  'OUR_MAP_OFF',
  'TOO_MANY_PINS',
  // The soundtrack: the song is on it already, or it is full (for the member or the trip).
  'SONG_THERE',
  'TOO_MANY_SONGS',
  // Receipts: off for this trip; the member has sent as many as they may; decided in the
  // meantime; an organizer's own, which another organizer decides.
  'RECEIPTS_OFF',
  'TOO_MANY_RECEIPTS',
  'RECEIPT_DECIDED',
  'OWN_RECEIPT',
  // Keeping a meal for later: only where the organizers offer it, and before it starts.
  'KEEP_NOT_OFFERED',
  // Screens: as many as a trip may have; a number that is wrong, used or too old.
  'TOO_MANY_SCREENS',
  'MOMENT_RUNNING',
  'CAPSULE_CLOSED',
  'SCREEN_CODE_INVALID',
  // The story of a place: Wikipedia did not answer, or has no article in any of our languages.
  'STORY_UNAVAILABLE',
  // Asking venues: five questions open at once at most; one that is decided or over takes no answer.
  'TOO_MANY_VENUE_REQUESTS',
  'VENUE_REQUEST_CLOSED',
  // A roll call that has ended takes no more ticks; tags need somebody to call.
  'ROLL_CALL_ENDED',
  'TAG_PHONE_NEEDED',
  // Phone notifications: the server has no push key; a push service the server does not call.
  'PUSH_OFF',
  'PUSH_SERVICE',
] as const;
export type BusinessError = (typeof businessErrors)[number];

export function isBusinessError(message: unknown): message is BusinessError {
  return typeof message === 'string' && (businessErrors as readonly string[]).includes(message);
}
