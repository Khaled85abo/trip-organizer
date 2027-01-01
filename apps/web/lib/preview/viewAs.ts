import { CONSENT_VERSION } from '@trip-organizer/shared';
import type { Timeline } from '@/lib/parse/timeline';
import type { Persona } from './preview';

/** Nobody on the trip: whatever belongs to a member does not belong to them. */
export const PREVIEW_MEMBER = 'preview';

/**
 * The trip as somebody else gets it (docs/plans/close-at-hand.md, section 3):
 * a member or a group guide who shares their needs, has joined, and has not
 * answered anything yet. Pure; what the organizer's own session read is not
 * changed, only shown differently.
 */
export function viewAs(timeline: Timeline, persona: Persona): Timeline {
  const role = persona.kind === 'guide' ? 'helper' : 'member';
  return {
    ...timeline,
    me: {
      ...timeline.me,
      memberId: PREVIEW_MEMBER,
      role,
      isOrganizer: false,
      rsvp: 'yes',
      guestNumber: null,
    },
    responses: [],
    choices: [],
    skips: [],
    profile: persona.profile,
    consent: {
      version: CONSENT_VERSION,
      givenAt: timeline.trip.startDate,
      organizers: true,
      partners: true,
      partnerNames: false,
      shareEmergencyContact: false,
    },
  };
}
