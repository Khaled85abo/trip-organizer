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
] as const;
export type BusinessError = (typeof businessErrors)[number];

export function isBusinessError(message: unknown): message is BusinessError {
  return typeof message === 'string' && (businessErrors as readonly string[]).includes(message);
}
