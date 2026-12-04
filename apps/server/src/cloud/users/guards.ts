import { z } from 'zod';
import { modePreferenceSchema, timeZoneSchema } from '@trip-organizer/shared';
import { assertOnlyKeys, forbidden, parseInput } from '../errors';
import type { ParseSdk } from '../types';

/** Profile fields a user may change on their own `_User` record. */
export const userEditableFields = [
  'displayName',
  'avatar',
  'locale',
  'digits',
  'timeZone',
  'prefs',
] as const;

const userFieldsSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  locale: z.enum(['en', 'sv', 'ar']).optional(),
  digits: z.enum(['latn', 'arab']).optional(),
  timeZone: timeZoneSchema.optional(),
  prefs: z
    .strictObject({
      mode: modePreferenceSchema.optional(),
      motion: z.enum(['system', 'reduce']).optional(),
      emailNotifications: z.boolean().optional(),
    })
    .optional(),
});

export function registerUserGuards(Parse: ParseSdk) {
  Parse.Cloud.beforeSave(Parse.User, (request) => {
    if (request.master) return;
    const user = request.object;
    const dirty = user.dirtyKeys();

    if (!request.original) {
      // A sign-up. Only a verified Keycloak sign-in may create a user; the
      // auth adapter has already verified the token by the time this runs.
      const authData = user.get('authData') as Record<string, unknown> | undefined;
      if (!authData?.keycloak) throw forbidden('Sign in with your account to continue.');
      assertOnlyKeys(dirty, ['authData', ...userEditableFields], 'Sign-up');
    } else {
      assertOnlyKeys(dirty, userEditableFields, 'Profile');
    }

    const changed = Object.fromEntries(
      dirty.filter((k) => k !== 'authData' && k !== 'avatar').map((k) => [k, user.get(k)]),
    );
    parseInput(userFieldsSchema, changed);
  });
}
