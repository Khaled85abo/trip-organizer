import type {
  AllergyEntry,
  Course,
  IntoleranceEntry,
  TranslatableText,
} from '@trip-organizer/shared';

/** The partner projection as `partnerView` returns it (apps/server/src/cloud/partners/projection.ts). */
export interface GuestNeeds {
  guestNumber: number;
  firstName?: string;
  dietType?: string;
  dietNote?: string;
  allergies?: AllergyEntry[];
  intolerances?: IntoleranceEntry[];
  alcohol?: string;
  accessibility?: Record<string, boolean | string>;
  choice?: { dishes?: Record<string, string>; alcohol?: string; slotId?: string };
  note?: string;
}

export interface PartnerActivity {
  id: string;
  type: string;
  title: TranslatableText;
  startAt: string;
  endAt: string | null;
  location: { name: string; address?: string; directionsNote?: string } | null;
  status: string;
  liveStatus: { kind: string; text?: string; delayMinutes?: number; at: string } | null;
  transport?: { mode: string; vehicle?: string; operator?: string; from?: string; to?: string };
  menu?: { menuMode: string; askDrinks: boolean; courses: Course[] };
  slots?: { id: string; startAt: string; capacity: number; label?: string; booked?: number }[];
  headcount?: number;
  /** Meals to keep for later: a count only. */
  keptForLater?: number;
  dishCounts?: { courseId: string; dishId: string; count: number }[];
  notChosen?: number;
  alcoholFree?: number;
  guests?: GuestNeeds[];
  needsNotShared?: number;
  /** Guests who said their meal was not right: a count only. */
  mealIssues?: number;
}

export type ChangeItem =
  | { activityId: string; kind: 'time' | 'place' | 'status' | 'menu' | 'added' }
  | { activityId: string; kind: 'headcount' | 'kept'; from: number; to: number }
  | { activityId: string; kind: 'dish'; dish: string; from: number; to: number }
  | { activityId: string; kind: 'guest_added' | 'guest_changed' | 'guest_removed'; guest: number };

export interface PartnerView {
  trip: {
    title: TranslatableText;
    timeZone: string;
    theme: { id: string };
    emoji: string | null;
    startDate: string;
    endDate: string;
  };
  partner: { name: string; type: string };
  organizerContact: { name?: string; email?: string; phone?: string };
  tripContacts: { name: string; phone: string; role?: string }[];
  scopes: string[];
  expiresAt: string;
  activities: PartnerActivity[];
  changes: ChangeItem[];
  generatedAt: string;
}
