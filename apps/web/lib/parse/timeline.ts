'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import {
  defaultTripSettings,
  isOrganizerRole,
  travelProfileSchema,
  type ActionState,
  type ActivityFacilities,
  type ActivityLocation,
  type GeoPoint,
  type ModePreference,
  isStepArt,
  type ModuleType,
  type StepArt,
  type Participation,
  type TranslatableText,
  type TravelProfile,
  type TripConsent,
  type TripMemberRole,
  type TripSettings,
  type TripStatus,
  type Wifi,
  type ReceiptRules,
} from '@trip-organizer/shared';
import { loadParse, type Parse } from './client';
import { KEPT_GC_TIME } from '@/lib/offline/keep';
import { useLiveInvalidation } from './liveQuery';
import { isPreviewing, usePreview } from '@/lib/preview/preview';
import { viewAs } from '@/lib/preview/viewAs';
import { useParseSession, type ParseSession } from './ParseSessionProvider';

/**
 * Everything one member sees of a trip, as plain objects: the timeline, their
 * own answers and choices, pods, recent changes, their consent and profile.
 * Queries run with the member's session, so ACLs decide what comes back, and
 * LiveQuery refreshes it when anything changes.
 */
type PObject = InstanceType<Parse['Object']>;

export interface TripInfo {
  id: string;
  title: TranslatableText;
  description: TranslatableText | null;
  startDate: string;
  endDate: string;
  timeZone: string;
  themeId: string;
  mode: ModePreference;
  /** The trip's accent from its cover photo, before contrast correction. */
  accent: string | null;
  cover: { width?: number; height?: number; dominant?: string } | null;
  emoji: string | null;
  status: TripStatus;
  destination: string | null;
  /** Where the trip goes, when known: the weather's fallback place. */
  destinationGeo: GeoPoint | null;
  settings: TripSettings;
  /** The painted weather scenes My Trip shows (docs/plans/weather-scenes.md), if any. */
  sceneSetId: string | null;
  /** The organizers' link to a shared playlist (docs/plans/in-good-company.md, section 4). */
  playlist?: string | null;
  /** Receipts are paid back, and how; null when they are off (section 7 of the same plan). */
  receipts?: ReceiptRules | null;
  /** Plan checker findings organizers marked "That's fine" (docs/plans/day-companions.md, 7). */
  planChecksDismissed?: string[];
}

export interface Me {
  memberId: string;
  userId: string;
  role: TripMemberRole;
  isOrganizer: boolean;
  rsvp: string;
  displayName: string;
  guestNumber: number | null;
  lastSeenAt: string | null;
}

export interface RosterMember {
  id: string;
  userId: string | null;
  displayName: string;
  role: TripMemberRole;
  rsvp: string;
}

export interface LiveStatus {
  kind: string;
  text?: string;
  delayMinutes?: number;
  at: string;
  by?: string;
  source?: string;
}

export interface TimelineActivity {
  id: string;
  type: ModuleType;
  title: TranslatableText;
  description: TranslatableText | null;
  startAt: string;
  endAt: string | null;
  allDay: boolean;
  location: ActivityLocation | null;
  participation: Participation;
  capacity: number | null;
  choiceDeadline: string | null;
  config: Record<string, unknown>;
  /** The look picked in the step gallery. */
  art: StepArt | null;
  /** What the step says, in short sentences; missing in a copy kept before it existed. */
  easyText?: TranslatableText | null;
  /** Access and health facilities, as the organizer described them. */
  facilities: ActivityFacilities | null;
  /** The network there. Missing in a copy the phone kept from before it existed. */
  wifi?: Wifi | null;
  status: 'planned' | 'cancelled';
  liveStatus: LiveStatus | null;
  updatedAt: string;
}

export interface TimelineAction extends ActionState {
  title: TranslatableText | null;
  body: TranslatableText | null;
  config: Record<string, unknown>;
  fallback: { type: string; defaultValue?: Record<string, unknown> };
  /** `change`: a change everyone is asked to confirm (docs/plans/close-at-hand.md, section 2). */
  source: 'module' | 'organizer' | 'change';
}

export interface MyResponse {
  id: string;
  actionId: string;
  status: 'done' | 'declined' | 'defaulted';
  value: Record<string, unknown>;
  at: string;
}

export interface MyChoice {
  id: string;
  activityId: string;
  kind: string;
  value: Record<string, unknown>;
  note: string | null;
  lockedAt: string | null;
}

export interface PodView {
  id: string;
  activityId: string;
  title: string;
  emoji: string | null;
  description: string | null;
  startAt: string | null;
  meetingPoint: string | null;
  capacity: number | null;
  inCount: number;
  createdBy: string;
  fromSuggestion: string | null;
  members: { memberId: string; status: 'in' | 'waitlist'; position: number | null }[];
}

export interface ChangeEntry {
  id: string;
  activityId: string | null;
  kind: string;
  fields: string[];
  actorName: string | null;
  at: string;
}

export interface Timeline {
  trip: TripInfo;
  me: Me;
  roster: RosterMember[];
  activities: TimelineActivity[];
  actions: TimelineAction[];
  responses: MyResponse[];
  choices: MyChoice[];
  pods: PodView[];
  changes: ChangeEntry[];
  consent: TripConsent | null;
  profile: TravelProfile | null;
  /**
   * The steps the member sits out (docs/plans/quiet-helpers.md, section 2), by
   * activity id. Missing in a copy the phone kept from before they existed.
   */
  skips?: string[];
}

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : null);
const id = (value: unknown) => (value as PObject | undefined)?.id ?? null;

export function mapTrip(trip: PObject): TripInfo {
  const theme = (trip.get('theme') ?? {}) as {
    id?: string;
    mode?: ModePreference;
    accent?: string;
  };
  const cover = trip.get('coverInfo') as
    { width?: number; height?: number; dominant?: string } | undefined;
  return {
    id: trip.id!,
    title: trip.get('title'),
    description: trip.get('description') ?? null,
    startDate: iso(trip.get('startDate'))!,
    endDate: iso(trip.get('endDate'))!,
    timeZone: trip.get('timeZone'),
    themeId: theme.id ?? 'home',
    mode: theme.mode ?? 'auto',
    accent: theme.accent ?? null,
    cover: cover ? { width: cover.width, height: cover.height, dominant: cover.dominant } : null,
    emoji: trip.get('emoji') ?? null,
    status: trip.get('status'),
    destination: (trip.get('destination') as { name?: string } | undefined)?.name ?? null,
    destinationGeo: (trip.get('destination') as { geo?: GeoPoint } | undefined)?.geo ?? null,
    settings: { ...defaultTripSettings, ...(trip.get('settings') ?? {}) },
    sceneSetId: id(trip.get('sceneSet')),
    playlist: trip.get('playlist') ?? null,
    receipts: trip.get('receipts') ?? null,
    planChecksDismissed: (trip.get('planChecksDismissed') as string[] | undefined) ?? [],
  };
}

export function mapActivity(a: PObject): TimelineActivity {
  const live = a.get('liveStatus') as (LiveStatus & { at: string | Date }) | undefined;
  return {
    id: a.id!,
    type: a.get('type'),
    title: a.get('title'),
    description: a.get('description') ?? null,
    startAt: iso(a.get('startAt'))!,
    endAt: iso(a.get('endAt')),
    allDay: Boolean(a.get('allDay')),
    location: a.get('location') ?? null,
    participation: a.get('participation') ?? 'everyone',
    capacity: a.get('capacity') ?? null,
    choiceDeadline: iso(a.get('choiceDeadline')),
    config: a.get('config') ?? {},
    art: isStepArt(a.get('art')) ? a.get('art') : null,
    easyText: a.get('easyText') ?? null,
    facilities: a.get('facilities') ?? null,
    wifi: a.get('wifi') ?? null,
    status: a.get('status') ?? 'planned',
    liveStatus: live
      ? { ...live, at: typeof live.at === 'string' ? live.at : iso(live.at)! }
      : null,
    updatedAt: iso(a.updatedAt)!,
  };
}

export function mapAction(a: PObject): TimelineAction {
  return {
    id: a.id!,
    ...(id(a.get('activity')) ? { activityId: id(a.get('activity'))! } : {}),
    kind: a.get('kind'),
    required: Boolean(a.get('required')),
    audience: ((a.get('audience') as { type?: string })?.type ??
      'everyone') as ActionState['audience'],
    ...(a.get('deadline') ? { deadline: iso(a.get('deadline'))! } : {}),
    ...(a.get('closedAt') ? { closedAt: iso(a.get('closedAt'))! } : {}),
    ...(a.get('moduleKey') ? { moduleKey: a.get('moduleKey') } : {}),
    title: a.get('title') ?? null,
    body: a.get('body') ?? null,
    config: a.get('config') ?? {},
    fallback: a.get('fallback') ?? { type: 'keep_open' },
    source: a.get('source'),
  };
}

function mapProfile(row: PObject | undefined): TravelProfile | null {
  if (!row) return null;
  const parsed = travelProfileSchema.safeParse({
    dietType: row.get('dietType') ?? undefined,
    dietNote: row.get('dietNote') ?? undefined,
    allergies: row.get('allergies') ?? undefined,
    intolerances: row.get('intolerances') ?? undefined,
    alcohol: row.get('alcohol') ?? undefined,
    accessibility: row.get('accessibility') ?? undefined,
    emergencyContact: row.get('emergencyContact') ?? undefined,
    phone: row.get('phone') ?? undefined,
  });
  return parsed.success ? parsed.data : null;
}

export async function fetchMyProfile({ sessionToken, userId }: ParseSession) {
  const Parse = await loadParse();
  const row = await new Parse.Query('TravelProfile')
    .equalTo('owner', Parse.User.createWithoutData(userId))
    .first({ sessionToken });
  return mapProfile(row);
}

export async function fetchTimeline(tripId: string, session: ParseSession): Promise<Timeline> {
  const Parse = await loadParse();
  const { sessionToken } = session;
  const opts = { sessionToken };
  const trip = await new Parse.Query('Trip').get(tripId, opts);
  const roster = await new Parse.Query('TripMember').equalTo('trip', trip).limit(1000).find(opts);
  const meRow = roster.find((m) => id(m.get('user')) === session.userId);
  if (!meRow) throw new Parse.Error(101, 'Not a member');

  const sinceFloor = new Date(Date.now() - 14 * 24 * 3600_000);
  const lastSeen = meRow.get('lastSeenAt') as Date | undefined;
  const since = lastSeen && lastSeen > sinceFloor ? lastSeen : sinceFloor;

  const [activities, actions, responses, choices, pods, podMembers, changes, mine, profile, skips] =
    await Promise.all([
      new Parse.Query('Activity').equalTo('trip', trip).ascending('startAt').limit(500).find(opts),
      new Parse.Query('Action').equalTo('trip', trip).limit(1000).find(opts),
      new Parse.Query('ActionResponse').equalTo('subject', meRow).limit(1000).find(opts),
      new Parse.Query('Choice').equalTo('tripMember', meRow).limit(500).find(opts),
      new Parse.Query('Pod').equalTo('trip', trip).limit(500).find(opts),
      new Parse.Query('PodMember').equalTo('trip', trip).limit(5000).find(opts),
      new Parse.Query('ChangeLog')
        .equalTo('trip', trip)
        .greaterThan('at', since)
        .descending('at')
        .limit(50)
        .find(opts),
      // The private row is the server's: the member's own consent comes through a function.
      Parse.Cloud.run('myTripConsent', { tripId }, opts) as Promise<{
        consent: TripConsent | null;
      }>,
      fetchMyProfile(session),
      // Only a mark on the plan: without it the plan is still worth showing.
      new Parse.Query('StepSkip')
        .equalTo('tripMember', meRow)
        .limit(500)
        .find(opts)
        .catch(() => [] as PObject[]),
    ]);

  const role = meRow.get('role') as TripMemberRole;
  return {
    trip: mapTrip(trip),
    me: {
      memberId: meRow.id!,
      userId: session.userId,
      role,
      isOrganizer: isOrganizerRole(role),
      rsvp: meRow.get('rsvp'),
      displayName: meRow.get('displayName') ?? '',
      guestNumber: meRow.get('guestNumber') ?? null,
      lastSeenAt: iso(lastSeen),
    },
    roster: roster.map((m) => ({
      id: m.id!,
      userId: id(m.get('user')),
      displayName: m.get('displayName') ?? '',
      role: m.get('role'),
      rsvp: m.get('rsvp'),
    })),
    activities: activities.map(mapActivity),
    // An archived trip takes no more answers (the server refuses them with
    // TRIP_ARCHIVED): what is still open shows as closed everywhere.
    actions: actions
      .map(mapAction)
      .map((a) =>
        trip.get('status') === 'archived' && !a.closedAt
          ? { ...a, closedAt: new Date().toISOString() }
          : a,
      ),
    responses: responses.map((r) => ({
      id: r.id!,
      actionId: id(r.get('action'))!,
      status: r.get('status'),
      value: r.get('value') ?? {},
      at: iso(r.get('at'))!,
    })),
    choices: choices.map((c) => ({
      id: c.id!,
      activityId: id(c.get('activity'))!,
      kind: c.get('kind'),
      value: c.get('value') ?? {},
      note: c.get('note') ?? null,
      lockedAt: iso(c.get('lockedAt')),
    })),
    pods: pods.map((p) => ({
      id: p.id!,
      activityId: id(p.get('activity'))!,
      title: p.get('title'),
      emoji: p.get('emoji') ?? null,
      description: p.get('description') ?? null,
      startAt: iso(p.get('startAt')),
      meetingPoint: (p.get('meetingPoint') as { text?: string } | undefined)?.text ?? null,
      capacity: p.get('capacity') ?? null,
      inCount: p.get('inCount') ?? 0,
      createdBy: id(p.get('createdBy'))!,
      fromSuggestion: p.get('fromSuggestion') ?? null,
      members: podMembers
        .filter((pm) => id(pm.get('pod')) === p.id)
        .map((pm) => ({
          memberId: id(pm.get('tripMember'))!,
          status: pm.get('status'),
          position: pm.get('position') ?? null,
        })),
    })),
    changes: changes.map((c) => ({
      id: c.id!,
      activityId: id(c.get('activity')),
      kind: c.get('kind'),
      fields: Object.keys((c.get('diff') as object | undefined) ?? {}),
      actorName: c.get('actorName') ?? null,
      at: iso(c.get('at'))!,
    })),
    consent: mine.consent,
    profile,
    skips: skips.map((s) => id(s.get('activity'))!),
  };
}

export const timelineKey = (tripId: string) => ['trip', tripId, 'timeline'] as const;

/**
 * The timeline, kept live: any change to the trip's activities, actions, pods or my answers refreshes
 * it. In a preview (lib/preview) it is the one somebody else would get; `asMyself` for what is about
 * the person holding the phone whatever the screen shows, such as an open safety check.
 */
export function useTimeline(tripId: string, { asMyself = false }: { asMyself?: boolean } = {}) {
  const session = useParseSession();
  const persona = usePreview(asMyself ? null : tripId);
  // Only an organizer looks through somebody else's eyes.
  const select = useCallback(
    (own: Timeline) => (persona && own.me.isOrganizer ? viewAs(own, persona) : own),
    [persona],
  );
  const key = timelineKey(tripId);
  const trip = (Parse: Parse) => Parse.Object.extend('Trip').createWithoutData(tripId);
  const byTrip = (className: string) => (Parse: Parse) =>
    new Parse.Query(className).equalTo('trip', trip(Parse));
  useLiveInvalidation(byTrip('Activity'), session.sessionToken, key, [tripId, 'Activity']);
  useLiveInvalidation(byTrip('Action'), session.sessionToken, key, [tripId, 'Action']);
  useLiveInvalidation(byTrip('ActionResponse'), session.sessionToken, key, [tripId, 'Response']);
  useLiveInvalidation(byTrip('Choice'), session.sessionToken, key, [tripId, 'Choice']);
  useLiveInvalidation(byTrip('Pod'), session.sessionToken, key, [tripId, 'Pod']);
  useLiveInvalidation(byTrip('PodMember'), session.sessionToken, key, [tripId, 'PodMember']);
  useLiveInvalidation(byTrip('StepSkip'), session.sessionToken, key, [tripId, 'StepSkip']);
  useLiveInvalidation(byTrip('ChangeLog'), session.sessionToken, key, [tripId, 'ChangeLog']);
  useLiveInvalidation(
    (Parse) => new Parse.Query('Trip').equalTo('objectId', tripId),
    session.sessionToken,
    key,
    [tripId, 'Trip'],
  );
  return useQuery({
    queryKey: key,
    queryFn: () => fetchTimeline(tripId, session),
    gcTime: KEPT_GC_TIME,
    select,
  });
}

/** Records that the member has seen the trip as it is now ("what's new since you last looked"). */
export function useMarkSeen(tripId: string) {
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  return useCallback(
    async (memberId: string) => {
      if (isPreviewing()) return;
      const Parse = await loadParse();
      const row = Parse.Object.extend('TripMember').createWithoutData(memberId) as PObject;
      row.set('lastSeenAt', new Date());
      await row.save(null, { sessionToken }).catch(() => undefined);
      void queryClient.invalidateQueries({ queryKey: timelineKey(tripId) });
    },
    [sessionToken, queryClient, tripId],
  );
}
