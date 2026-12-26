import { z } from 'zod';
import {
  displayNameSchema,
  languageSchema,
  modePreferenceSchema,
  notifyPrefsSchema,
  quietHoursSchema,
  timeZoneSchema,
} from '@trip-organizer/shared';
import { assertOnlyKeys, forbidden, parseInput } from '../errors';
import type { ParseSdk } from '../types';

/** Profile fields a user may change on their own `_User` record. */
export const userEditableFields = ['displayName', 'locale', 'digits', 'timeZone', 'prefs'] as const;

const userFieldsSchema = z.object({
  displayName: displayNameSchema.optional(),
  locale: languageSchema.optional(),
  digits: z.enum(['latn', 'arab']).optional(),
  timeZone: timeZoneSchema.optional(),
  prefs: z
    .strictObject({
      mode: modePreferenceSchema.optional(),
      motion: z.enum(['system', 'reduce']).optional(),
      emailNotifications: z.boolean().optional(),
      // Notification settings (docs/plans/web-push.md, section 3.4).
      notify: notifyPrefsSchema.optional(),
      quietHours: quietHoursSchema.optional(),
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
      dirty.filter((k) => k !== 'authData').map((k) => [k, user.get(k)]),
    );
    // What was checked is what is kept: names lose direction controls (S47).
    const parsed = parseInput(userFieldsSchema, changed);
    if (parsed.displayName !== undefined) user.set('displayName', parsed.displayName);
  });
}
