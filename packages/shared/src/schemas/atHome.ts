import { z } from 'zod';
import { homeReports, type FollowLeg } from '../atHome';
import type { Language } from '../i18n/locales';
import { transportModes } from '../modules/configs';
import { languageSchema, stripBidiControls, timeZoneSchema, type TranslatableText } from './common';
import { localIdSchema, objectIdSchema } from './ids';

/** People at home (docs/plans/people-at-home.md): the inputs and answers of its Cloud functions. */
const line = (max: number) => z.string().overwrite(stripBidiControls).trim().min(1).max(max);
const instant = z.iso.datetime({ offset: true });

/** A step of the trip, or a journey of the member's own. */
export const OWN_LEG = 'own:';
const legId = z.string().regex(/^(?:[A-Za-z0-9]{1,32}|own:[A-Za-z0-9_-]{1,40})$/, 'Invalid id');

export const homeTripInputSchema = z.strictObject({ tripId: objectIdSchema });

export const saveHomeLinkInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** To change one; omitted for a new one. */
  linkId: objectIdSchema.optional(),
  /** *Mum and Dad*: only the member sees it. */
  name: line(40),
  locale: languageSchema,
});
export const homeLinkIdInputSchema = z.strictObject({ linkId: objectIdSchema });

export const showHomeLegInputSchema = z.strictObject({
  tripId: objectIdSchema,
  legId,
  shown: z.boolean(),
});

export const reportHomeLegInputSchema = z.strictObject({
  tripId: objectIdSchema,
  legId,
  what: z.enum(homeReports),
  /** False takes it back. */
  on: z.boolean(),
  /** When the member tapped: a phone without signal sends it later. */
  at: instant,
});

const ownJourney = z.strictObject({
  mode: z.enum(transportModes),
  from: line(80),
  to: line(80),
  number: line(20).optional(),
  startAt: instant,
  endAt: instant.optional(),
});
export const saveOwnJourneyInputSchema = ownJourney
  .extend({ tripId: objectIdSchema, id: localIdSchema.optional() })
  .refine((v) => !v.endAt || Date.parse(v.endAt) > Date.parse(v.startAt), {
    message: 'Arrives before it leaves',
    path: ['endAt'],
  });
export const deleteOwnJourneyInputSchema = z.strictObject({
  tripId: objectIdSchema,
  id: localIdSchema,
});
export type OwnJourney = z.infer<typeof ownJourney> & { id: string };

// --- The people at home, without an account --------------------------------

/** 32 random bytes, base64url: the link's token, and an email's own. */
export const followTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const followViewInputSchema = z.strictObject({ token: followTokenSchema });
export const followEmailInputSchema = z.strictObject({
  token: followTokenSchema,
  email: z.email().max(200),
  locale: languageSchema,
  /** The reader's, for the times in the emails. */
  timeZone: timeZoneSchema,
});
export const followMailInputSchema = z.strictObject({ token: followTokenSchema });
export const setFollowMailInputSchema = z.strictObject({
  token: followTokenSchema,
  on: z.boolean(),
});

/** What the people at home get: this, and nothing else of the trip. */
export interface FollowView {
  /** The member's first name. */
  name: string;
  /** For the page's colours. */
  themeId: string;
  now: string;
  legs: FollowLeg[];
}

export interface FollowMailView {
  name: string;
  themeId: string;
  /** Shortened: a***@example.org. */
  email: string;
  on: boolean;
}

/** A journey as the member sees it, with why others may not. */
export interface HomeLeg extends Omit<FollowLeg, 'key'> {
  /** The step's id, or `own:` and the journey's. */
  id: string;
  own: boolean;
  /** The step's name, for the member to know it by. Not told to anybody else. */
  title: TranslatableText | null;
  shown: boolean;
  /**
   * Not shown, whatever the switch says: the member has not chosen how to
   * travel (`undecided`), travels their own way at other times (`ownWay`), or
   * the step has no time yet (`noTime`).
   */
  blocked: 'undecided' | 'ownWay' | 'noTime' | null;
}

export interface HomeLinkView {
  id: string;
  name: string;
  locale: Language;
  /** Null when the server's secret has changed since: a new link helps. */
  token: string | null;
}

/** What `myHome` answers, to the member alone. */
export interface HomeView {
  /** Off for this trip: the organizers' choice. */
  on: boolean;
  /** When the links stop. */
  ends: string;
  legs: HomeLeg[];
  links: HomeLinkView[];
}
