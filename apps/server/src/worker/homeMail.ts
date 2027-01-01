import type { Db } from 'mongodb';
import {
  LEG_CHANGE_MS,
  LEG_GRACE_MS,
  LEG_PAST_MS,
  legPhase,
  legTimes,
  MAX_LEG_CHANGES,
  type HomeLeg,
} from '@trip-organizer/shared';
import { endsOf, homeIsOn, legsOf, shownLegs } from '../cloud/atHome/legs';
import { themeOf } from '../cloud/atHome/follow';
import { tokenOf } from '../cloud/atHome/tokens';
import { findAll, firstNameOf, master, type ParseObject } from '../cloud/context';
import type { CloudDeps, ParseSdk } from '../cloud/types';
import { emailLocale, formatDateTime, renderEmail, type EmailKind } from '../email/templates';
import { serverMessages } from '../i18n/messages';

/**
 * Emails to people at home (docs/plans/people-at-home.md, section 5): a
 * journey is about to begin, its time has changed since, it is cancelled, or
 * the member says that they have arrived. Nobody is ever told that a member
 * has *not* been heard from.
 */
const DAY = 24 * 3_600_000;

interface Ctx {
  Parse: ParseSdk;
  deps: CloudDeps;
  db: Db;
}

/** What one address was told about one journey. */
interface Told {
  /** The times of the last email about it, in milliseconds; `null` once it was cancelled. */
  soon?: { start: number; end: number | null } | null;
  changes?: number;
  arrived?: boolean;
}

export interface HomeMail {
  kind: Extract<EmailKind, 'followSoon' | 'followChanged' | 'followCancelled' | 'followArrived'>;
  told: Told;
}

/** The email a journey calls for now, if any, and what the address then knows. */
export function homeMailFor(
  leg: HomeLeg,
  told: Told | undefined,
  confirmedAt: Date,
  now: Date,
): HomeMail | null {
  if (told?.arrived) return null;
  if (leg.arrivedAt) {
    const at = Date.parse(leg.arrivedAt);
    // A minute to undo it; and nothing about an arrival from before they asked, or long ago.
    const due = +now - at >= LEG_GRACE_MS && +now - at < LEG_PAST_MS && at > +confirmedAt;
    return due ? { kind: 'followArrived', told: { ...told, arrived: true } } : null;
  }
  const phase = legPhase(leg, now);
  const times = legTimes(leg);
  if (told?.soon === undefined)
    return phase === 'soon' || (phase === 'onboard' && times.start > +now)
      ? { kind: 'followSoon', told: { ...told, soon: times } }
      : null;
  // It has begun and ended by what they know: no more about it but the arrival.
  const known = told.soon;
  if (known && (known.end ?? known.start) < +now) return null;
  const changes = told.changes ?? 0;
  if (changes >= MAX_LEG_CHANGES) return null;
  if (phase === 'cancelled')
    return known
      ? { kind: 'followCancelled', told: { ...told, soon: null, changes: changes + 1 } }
      : null;
  const moved =
    !known ||
    Math.abs(known.start - times.start) >= LEG_CHANGE_MS ||
    Math.abs((known.end ?? 0) - (times.end ?? 0)) >= LEG_CHANGE_MS;
  return moved && phase !== 'past'
    ? { kind: 'followChanged', told: { ...told, soon: times, changes: changes + 1 } }
    : null;
}

/** Claims what will be told, so that two workers never send the same email. */
async function claim(db: Db, rowId: string, legId: string, before: Told | undefined, after: Told) {
  const field = `told.${legId}`;
  const res = await db
    .collection<{ _id: string }>('HomeEmail')
    .updateOne({ _id: rowId, [field]: before ?? { $exists: false } }, { $set: { [field]: after } });
  return res.modifiedCount === 1;
}

async function release(db: Db, rowId: string, legId: string, before: Told | undefined) {
  const field = `told.${legId}`;
  await db
    .collection<{ _id: string }>('HomeEmail')
    .updateOne(
      { _id: rowId },
      before ? { $set: { [field]: before } } : { $unset: { [field]: '' } },
    );
}

/** The journey in a line: *Flight SK 1415, Arlanda → Paris*. */
function journeyLine(leg: HomeLeg, locale: keyof typeof serverMessages): string {
  const mode = serverMessages[locale].follow.modes[leg.mode];
  const what = [mode, leg.number].filter(Boolean).join(' ');
  const route = [leg.from, leg.to].filter(Boolean).join(' – ');
  return [what, route].filter(Boolean).join(', ');
}

export async function sendHomeMail({ Parse, deps, db }: Ctx, now = new Date()) {
  const trips = new Parse.Query('Trip')
    .containedIn('status', ['planning', 'live', 'wrapped'])
    .lessThan('startDate', new Date(+now + 30 * DAY));
  const rows = await findAll(
    new Parse.Query('HomeEmail')
      .equalTo('status', 'on')
      .matchesQuery('trip', trips)
      .include(['trip', 'tripMember', 'link']),
  );
  const byMember = new Map<string, ParseObject[]>();
  for (const row of rows) {
    const member = row.get('tripMember') as ParseObject | undefined;
    const trip = row.get('trip') as ParseObject | undefined;
    if (!member?.get('role') || !trip || !row.get('link')?.get?.('seed') || !homeIsOn(trip))
      continue;
    byMember.set(member.id!, [...(byMember.get(member.id!) ?? []), row]);
  }

  let sent = 0;
  for (const mine of byMember.values()) {
    const trip = mine[0]!.get('trip') as ParseObject;
    const member = mine[0]!.get('tripMember') as ParseObject;
    const all = await legsOf(Parse, trip, member);
    if (endsOf(trip, all) <= now) continue;
    for (const leg of shownLegs(all))
      for (const row of mine) {
        const told = (row.get('told') as Record<string, Told> | undefined)?.[leg.id];
        const mail = homeMailFor(leg, told, row.get('confirmedAt') as Date, now);
        if (!mail || !(await claim(db, row.id!, leg.id, told, mail.told))) continue;
        try {
          await send(deps, trip, member, row, leg, mail.kind);
          sent += 1;
        } catch {
          // The mail server is away: the next minute tries again (the mailer has logged it).
          await release(db, row.id!, leg.id, told);
        }
      }
  }
  return { sent };
}

async function send(
  deps: CloudDeps,
  trip: ParseObject,
  member: ParseObject,
  row: ParseObject,
  leg: HomeLeg,
  kind: HomeMail['kind'],
) {
  const locale = emailLocale(row.get('locale'));
  const words = serverMessages[locale].follow;
  const at = (ms: number) => formatDateTime(new Date(ms), locale, row.get('timeZone') as string);
  const { start, end } = legTimes(leg);
  const page = tokenOf(deps, 'link', row.get('link') as ParseObject);
  const stop = tokenOf(deps, 'mail', row);
  const name = firstNameOf(member);
  await deps.mailer.send(
    renderEmail({
      kind,
      to: row.get('email') as string,
      locale,
      themeId: themeOf(trip),
      // A link made with an older secret of the server still opens, but cannot be told again.
      ...(page ? { link: `${deps.config.WEB_URL}/${locale}/follow/${page}` } : {}),
      ...(stop ? { stopLink: `${deps.config.WEB_URL}/${locale}/follow/mail/${stop}` } : {}),
      params: {
        name,
        journey: journeyLine(leg, locale),
        start: at(start),
        arrival: end === null ? '' : words.arrival.replace('{time}', () => at(end)),
        news: (leg.mode === 'flight' ? words.landed : words.arrived).replace('{name}', () => name),
        said: leg.arrivedAt ? at(Date.parse(leg.arrivedAt)) : '',
      },
    }),
  );
}

/** Three days after the trip, or the member's last journey, all of it goes (D12). */
export async function purgeHome({ Parse }: Ctx, now = new Date()) {
  const over = new Parse.Query('Trip').lessThan('endDate', new Date(+now - 3 * DAY));
  const rows = (
    await Promise.all(
      ['HomeJourney', 'HomeLink'].map((name) =>
        findAll(new Parse.Query(name).matchesQuery('trip', over).include(['trip', 'tripMember'])),
      ),
    )
  ).flat();
  const members = new Map(
    rows.map((row) => [(row.get('tripMember') as ParseObject).id!, row] as const),
  );
  let purged = 0;
  for (const row of members.values()) {
    const member = row.get('tripMember') as ParseObject;
    const trip = row.get('trip') as ParseObject;
    if (trip?.get('endDate') && member.get('role')) {
      if (endsOf(trip, await legsOf(Parse, trip, member)) > now) continue;
    }
    for (const name of ['HomeEmail', 'HomeLink', 'HomeJourney'])
      await Parse.Object.destroyAll(
        await findAll(new Parse.Query(name).equalTo('tripMember', member)),
        master,
      );
    purged += 1;
  }
  return { purged };
}
