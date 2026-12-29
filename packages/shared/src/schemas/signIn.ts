import { z } from 'zod';
import { languageSchema, stripBidiControls } from './common';
import { emailSchema } from './invitation';

/**
 * Sign-in with a code sent by email (docs/06-architecture.md#authentication).
 * Members type the code into the app, so it also works in an installed PWA,
 * which on iOS does not share cookies with the mail app's browser.
 */
export const SIGN_IN_CODE_LENGTH = 6;
/** How long a code works after it is sent. */
export const SIGN_IN_CODE_TTL_MINUTES = 10;
/** Wrong guesses a code survives; then it stops working and a new one is needed. */
export const SIGN_IN_CODE_MAX_ATTEMPTS = 5;
/** Codes one address can receive per hour, and per day. */
export const SIGN_IN_CODES_PER_HOUR = 5;
export const SIGN_IN_CODES_PER_DAY = 10;
/** The app waits this long before it offers to send another code. */
export const SIGN_IN_CODE_RESEND_SECONDS = 30;

/** Digits only; spaces and dashes a member types or pastes are dropped. */
export const signInCodeSchema = z
  .string()
  .transform((s) => s.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(new RegExp(`^\\d{${SIGN_IN_CODE_LENGTH}}$`), 'Invalid code'));

export const requestSignInCodeInputSchema = z.strictObject({
  email: emailSchema,
  locale: languageSchema.default('en'),
});

export const signInWithCodeInputSchema = z.strictObject({
  email: emailSchema,
  code: signInCodeSchema,
  locale: languageSchema.optional(),
});

export const displayNameSchema = z.string().overwrite(stripBidiControls).trim().min(1).max(80);

/**
 * Development only: sign in as an address without a code while no email
 * service runs (docs/06-architecture.md#development-sign-in). The server
 * offers it only when `DEV_SIGN_IN` allows, and only to this machine.
 */
export const devSignInInputSchema = z.strictObject({
  email: emailSchema,
  locale: languageSchema.optional(),
});
