import {
  appliesTo,
  hasNeeds,
  joinedOptInActivities,
  mealConfigSchema,
  objectIdSchema,
  pickText,
  ticketedConfigSchema,
  languageSchema,
  type ActionState,
  type ProfileSnapshot,
  type ResponseState,
  type TranslatableText,
  type TripConsent,
} from '@trip-organizer/shared';
import { z } from 'zod';
import {
  audit,
  master,
  organizerAccess,
  requireUser,
  skippedSteps,
  skippersOf,
  travellingMembers,
  type ParseObject,
  type ParseUser,
} from '../context';
import { invalid, parseInput } from '../errors';
import { mealsToKeep } from '../moments/mealKeeps';
import { notify } from '../notify';
import { serverMessages } from '../../i18n/messages';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * The organizer's completion dashboard (docs/04-features.md#completion-dashboard-p2):
 * who has done what, a dietary summary from consented snapshots, nudges, and
 * per-activity exports. Organizer-only; every read of health data is logged.
 */
const NUDGE_COOLDOWN_MS = 60 * 60_000;
/** A byte-order mark, so spreadsheet apps read the CSV as UTF-8 (å, ä, ö). */
const BOM = String.fromCharCode(0xfeff);

function actionState(action: ParseObject): ActionState {
  return {
    id: action.id!,
    ...(action.get('activity') ? { activityId: (action.get('activity') as ParseObject).id! } : {}),
    kind: action.get('kind'),
    required: Boolean(action.get('required')),
    audience: ((action.get('audience') as { type?: string })?.type ??
      'everyone') as ActionState['audience'],
    ...(action.get('deadline') ? { deadline: (action.get('deadline') as Date).toISOString() } : {}),
    ...(action.get('closedAt') ? { closedAt: (action.get('closedAt') as Date).toISOString() } : {}),
    ...(action.get('moduleKey') ? { moduleKey: action.get('moduleKey') as string } : {}),
  };
}

/** Per member: which of the trip's actions apply to them and which they answered. */
async function completion(Parse: ParseSdk, trip: ParseObject) {
  const [members, actions, responses, skips] = await Promise.all([
    travellingMembers(Parse, trip),
    new Parse.Query('Action').equalTo('trip', trip).include('activity').limit(1000).find(master),
    new Parse.Query('ActionResponse').equalTo('trip', trip).limit(50_000).find(master),
    skippedSteps(Parse, trip),
  ]);
  const states = actions.map(actionState);
  const byMember = new Map<string, ResponseState[]>();
  for (const r of responses) {
    const id = (r.get('subject') as ParseObject).id!;
    const list = byMember.get(id) ?? [];
    list.push({
      actionId: (r.get('action') as ParseObject).id!,
      status: r.get('status'),
      value: r.get('value'),
    });
    byMember.set(id, list);
  }
  const perAction = actions.map((action, i) => {
    const state = states[i]!;
    let audience = 0;
    const missing: string[] = [];
    for (const member of members) {
      const mine = byMember.get(member.id!) ?? [];
      if (!appliesTo(state, joinedOptInActivities(states, mine))) continue;
      // Sitting the step out: it asks nothing of them.
      if (skips.has(member.id!, state.activityId)) continue;
      audience += 1;
      if (!mine.some((r) => r.actionId === state.id)) missing.push(member.id!);
    }
    const activity = action.get('activity') as ParseObject | undefined;
    return {
      action,
      activity,
      summary: {
        id: action.id!,
        activityId: activity?.id ?? null,
        activityTitle: (activity?.get('title') as TranslatableText | undefined) ?? null,
        activityStartAt: (activity?.get('startAt') as Date | undefined)?.toISOString() ?? null,
        kind: state.kind,
        moduleKey: state.moduleKey ?? null,
        title: (action.get('title') as TranslatableText | undefined) ?? null,
        required: state.required,
        deadline: state.deadline ?? null,
        closedAt: state.closedAt ?? null,
        lastNudgedAt: (action.get('lastNudgedAt') as Date | undefined)?.toISOString() ?? null,
        audience,
        done: audience - missing.length,
        missing,
      },
    };
  });
  return { members, perAction };
}

/** The CSV's columns, named in the organizer's language; the values stay codes a kitchen can sort. */
const csvColumns = [
  'guest',
  'name',
  'attending',
  'choice',
  'alcohol',
  'slot',
  'note',
  'diet',
  'allergies',
  'intolerances',
  'accessibility',
] as const;

export function registerDashboard(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('getCompletion', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(z.object({ tripId: objectIdSchema }), request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const { perAction } = await completion(Parse, trip);
    const everyone = await new Parse.Query('TripMember')
      .equalTo('trip', trip)
      .limit(1000)
      .find(master);
    const privateRows = await new Parse.Query('TripMemberPrivate')
      .containedIn('tripMember', everyone)
      .limit(1000)
      .find(master);
    const privateOf = new Map(
      privateRows.map((r) => [(r.get('tripMember') as ParseObject).id!, r]),
    );

    const dietary = {
      byAllergen: {} as Record<string, Record<string, number>>,
      byDiet: {} as Record<string, number>,
      alcoholFree: 0,
      accessibility: {} as Record<string, number>,
      withNeeds: 0,
      notShared: 0,
    };
    const members = everyone.map((member) => {
      const row = privateOf.get(member.id!);
      const consent = (row?.get('consent') as TripConsent | undefined) ?? null;
      const snapshot = (row?.get('profileSnapshot') as ProfileSnapshot | undefined) ?? null;
      const travelling = member.get('rsvp') !== 'no';
      if (travelling) {
        if (!consent?.organizers) dietary.notShared += 1;
        if (snapshot && hasNeeds(snapshot)) {
          dietary.withNeeds += 1;
          if (snapshot.dietType && snapshot.dietType !== 'none')
            dietary.byDiet[snapshot.dietType] = (dietary.byDiet[snapshot.dietType] ?? 0) + 1;
          if (snapshot.alcohol === 'no') dietary.alcoholFree += 1;
          for (const a of [...(snapshot.allergies ?? []), ...(snapshot.intolerances ?? [])]) {
            if (!a.code) continue;
            const entry = (dietary.byAllergen[a.code] ??= {});
            entry[a.severity] = (entry[a.severity] ?? 0) + 1;
          }
          for (const [key, value] of Object.entries(snapshot.accessibility ?? {}))
            if (value === true) dietary.accessibility[key] = (dietary.accessibility[key] ?? 0) + 1;
        }
      }
      return {
        id: member.id!,
        displayName: (member.get('displayName') as string) ?? '',
        role: member.get('role') as string,
        rsvp: member.get('rsvp') as string,
        guestNumber: (member.get('guestNumber') as number | undefined) ?? null,
        consent: consent
          ? { organizers: consent.organizers, partners: consent.partners, givenAt: consent.givenAt }
          : null,
        needs: consent?.organizers ? snapshot : null,
        emergencyContact: consent?.organizers ? (row?.get('emergencyContact') ?? null) : null,
      };
    });

    await audit(Parse, {
      trip,
      actorType: 'user',
      actor: user.id,
      action: 'private.read',
      target: 'dashboard',
    });
    return {
      members,
      actions: perAction.map((a) => a.summary),
      dietary,
      totals: {
        members: everyone.length,
        travelling: everyone.filter((m) => m.get('rsvp') !== 'no').length,
        consented: members.filter((m) => m.consent?.organizers).length,
      },
    };
  });

  Parse.Cloud.define('nudge', async (request) => {
    const user = requireUser(Parse, request.user);
    const { actionId } = parseInput(z.object({ actionId: objectIdSchema }), request.params);
    const action = await new Parse.Query('Action').get(actionId, master).catch(() => null);
    if (!action) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Action not found.');
    const { trip, member } = await organizerAccess(
      Parse,
      (action.get('trip') as ParseObject).id!,
      user,
    );
    const last = action.get('lastNudgedAt') as Date | undefined;
    if (last && Date.now() - last.getTime() < NUDGE_COOLDOWN_MS) throw invalid('NUDGED_RECENTLY');

    const { perAction } = await completion(Parse, trip);
    const entry = perAction.find((a) => a.action.id === action.id);
    const missing = new Set(entry?.summary.missing ?? []);
    if (!missing.size) return { nudged: 0 };
    // Everyone missing, not Parse's default first 100 (S40).
    const rows = await new Parse.Query('TripMember')
      .containedIn('objectId', [...missing])
      .limit(missing.size)
      .find(master);
    const tripTitle = trip.get('title') as TranslatableText;
    const activity = entry?.activity;
    const label =
      (action.get('title') as TranslatableText | undefined) ??
      (activity?.get('title') as TranslatableText | undefined) ??
      tripTitle;
    const organizer = (member.get('displayName') as string) || '';
    await notify(Parse, deps, {
      users: rows.map((r) => r.get('user') as ParseUser),
      trip,
      kind: 'nudge',
      payload: {
        organizer,
        action: label,
        trip: tripTitle,
        tripId: trip.id,
        ...(activity ? { activityId: activity.id } : {}),
      },
      email: {
        kind: 'nudge',
        path: `/trips/${trip.id}${activity ? `?focus=${activity.id}` : '/todo'}`,
        params: (locale) => ({
          organizer,
          action: pickText(label, locale),
          trip: pickText(tripTitle, locale),
        }),
      },
    });
    action.set('lastNudgedAt', new Date());
    await action.save(null, master);
    return { nudged: rows.length };
  });

  /** Everything an organizer needs to hand over for one activity: who comes, what they chose, their needs. */
  async function activityReport(user: ParseUser, activityId: string) {
    const activity = await new Parse.Query('Activity').get(activityId, master).catch(() => null);
    if (!activity) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Activity not found.');
    const { trip } = await organizerAccess(Parse, (activity.get('trip') as ParseObject).id!, user);
    const members = await travellingMembers(Parse, trip);
    const [privateRows, choices, rsvp, sitsOut] = await Promise.all([
      new Parse.Query('TripMemberPrivate')
        .containedIn('tripMember', members)
        .limit(1000)
        .find(master),
      new Parse.Query('Choice').equalTo('activity', activity).limit(10_000).find(master),
      new Parse.Query('Action')
        .equalTo('activity', activity)
        .equalTo('moduleKey', 'rsvp')
        .first(master),
      skippersOf(Parse, activity),
    ]);
    const rsvps = rsvp
      ? await new Parse.Query('ActionResponse').equalTo('action', rsvp).limit(10_000).find(master)
      : [];
    const privateOf = new Map(
      privateRows.map((r) => [(r.get('tripMember') as ParseObject).id!, r]),
    );
    const choiceOf = new Map(choices.map((c) => [(c.get('tripMember') as ParseObject).id!, c]));
    const rsvpOf = new Map(
      rsvps.map((r) => [
        (r.get('subject') as ParseObject).id!,
        (r.get('value') as { answer?: string }).answer,
      ]),
    );
    const optIn = activity.get('participation') === 'opt_in';
    const type = activity.get('type') as string;
    const meal = type === 'meal' ? mealConfigSchema.parse(activity.get('config')) : null;
    const ticketed =
      type === 'ticketed' ? ticketedConfigSchema.parse(activity.get('config')) : null;
    const dishName = new Map(
      (meal?.courses ?? []).flatMap((c) => c.dishes.map((d) => [d.id, d.name] as const)),
    );

    const rows = members
      .map((m) => {
        const consent = privateOf.get(m.id!)?.get('consent') as TripConsent | undefined;
        const needs = consent?.organizers
          ? ((privateOf.get(m.id!)?.get('profileSnapshot') as ProfileSnapshot | undefined) ?? null)
          : null;
        const choice = choiceOf.get(m.id!);
        const value = (choice?.get('value') ?? {}) as {
          dishes?: Record<string, string>;
          alcohol?: string;
          slotId?: string;
        };
        return {
          memberId: m.id!,
          guestNumber: (m.get('guestNumber') as number | undefined) ?? null,
          name: (m.get('displayName') as string) ?? '',
          attending: !sitsOut.has(m.id!) && (optIn ? rsvpOf.get(m.id!) === 'yes' : true),
          rsvp: optIn ? (rsvpOf.get(m.id!) ?? null) : null,
          dishes: Object.values(value.dishes ?? {}).map((id) => dishName.get(id) ?? null),
          alcohol: value.alcohol ?? null,
          slot: value.slotId
            ? (ticketed?.slots.find((s) => s.id === value.slotId)?.startAt ?? null)
            : null,
          note: (choice?.get('note') as string | undefined) ?? null,
          consented: Boolean(consent?.organizers),
          needs,
        };
      })
      .sort((a, b) => (a.guestNumber ?? 0) - (b.guestNumber ?? 0));
    await audit(Parse, {
      trip,
      actorType: 'user',
      actor: user.id,
      action: 'export',
      target: activity.id,
    });
    return {
      activity: {
        id: activity.id!,
        type,
        title: activity.get('title') as TranslatableText,
        startAt: (activity.get('startAt') as Date).toISOString(),
        location: activity.get('location') ?? null,
        // A number, also for organizers: who asked may say what they believe.
        keptForLater: await mealsToKeep(
          Parse,
          activity,
          new Set(rows.filter((r) => r.attending).map((r) => r.memberId)),
        ),
      },
      trip: {
        title: trip.get('title') as TranslatableText,
        timeZone: trip.get('timeZone') as string,
      },
      rows,
    };
  }

  Parse.Cloud.define('getActivityReport', async (request) => {
    const user = requireUser(Parse, request.user);
    const { activityId } = parseInput(z.object({ activityId: objectIdSchema }), request.params);
    return activityReport(user, activityId);
  });

  Parse.Cloud.define('exportActivityCsv', async (request) => {
    const user = requireUser(Parse, request.user);
    const { activityId, locale } = parseInput(
      z.object({ activityId: objectIdSchema, locale: languageSchema.default('en') }),
      request.params,
    );
    const report = await activityReport(user, activityId);
    const names = serverMessages[locale].csv;
    const header = csvColumns.map((c) => names[c]);
    const lines = report.rows.map((r) => [
      r.guestNumber ?? '',
      r.name,
      r.attending ? 'yes' : 'no',
      r.dishes.map((d) => (d ? pickText(d, locale) : '')).join(' / '),
      r.alcohol ?? '',
      r.slot ?? '',
      r.note ?? '',
      r.needs?.dietType && r.needs.dietType !== 'none' ? r.needs.dietType : '',
      (r.needs?.allergies ?? [])
        .map((a) => `${a.code} (${a.severity}${a.adrenalinePen ? ', pen' : ''})`)
        .join('; '),
      (r.needs?.intolerances ?? []).map((i) => `${i.code ?? i.label} (${i.severity})`).join('; '),
      Object.entries(r.needs?.accessibility ?? {})
        .filter(([, v]) => v === true)
        .map(([k]) => k)
        .join('; '),
    ]);
    const csv = [header, ...lines].map((row) => row.map(csvCell).join(',')).join('\r\n');
    const name = pickText(report.activity.title, locale)
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .slice(0, 40);
    return { filename: `${name || 'activity'}.csv`, csv: `${BOM}${csv}` };
  });
}

/** Quotes a CSV cell and defuses spreadsheet formulas (CSV injection). */
export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n;]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text;
}
