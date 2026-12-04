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
] as const;
export type BusinessError = (typeof businessErrors)[number];

export function isBusinessError(message: unknown): message is BusinessError {
  return typeof message === 'string' && (businessErrors as readonly string[]).includes(message);
}
