import { guideRoles, type GeoPoint, type TranslatableText } from '@trip-organizer/shared';
import type { LocationShareItem } from '@/lib/parse/locationShares';
import type { RosterMember } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';

/**
 * What the compass can point at (docs/plans/day-companions.md, section 4):
 * the step asked for, the next meeting point with a place, the next step with
 * a place, and any guide sharing their position with the member. Guides'
 * positions come through the existing location share; nothing new is stored.
 */
export type FindTarget =
  | {
      id: string;
      kind: 'meeting' | 'step';
      title: TranslatableText;
      place: GeoPoint;
      activityId: string;
    }
  | { id: string; kind: 'guide'; name: string; place: GeoPoint; at: string };

export function findTargets(
  points: Point[],
  shares: LocationShareItem[],
  roster: RosterMember[],
  me: string,
  now: Date,
  requested?: string,
): FindTarget[] {
  const upcoming = points.filter(
    (p) =>
      p.joined &&
      p.activity.status !== 'cancelled' &&
      p.phase !== 'past' &&
      p.activity.location?.geo,
  );
  const asTarget = (p: Point, kind: 'meeting' | 'step'): FindTarget => ({
    id: `step:${p.activity.id}`,
    kind,
    title: p.activity.title,
    place: p.activity.location!.geo!,
    activityId: p.activity.id,
  });
  const out: FindTarget[] = [];
  const asked = points.find((p) => p.activity.id === requested && p.activity.location?.geo);
  if (asked) out.push(asTarget(asked, asked.activity.type === 'gathering' ? 'meeting' : 'step'));
  const meeting = upcoming.find((p) => p.activity.type === 'gathering');
  if (meeting) out.push(asTarget(meeting, 'meeting'));
  const next = upcoming.find((p) => p.activity.type !== 'gathering');
  if (next) out.push(asTarget(next, 'step'));

  const guides = new Set(
    roster
      .filter((m) => (guideRoles as readonly string[]).includes(m.role) && m.id !== me)
      .map((m) => m.id),
  );
  for (const share of shares) {
    if (!guides.has(share.memberId) || Date.parse(share.sharingUntil) <= now.getTime()) continue;
    out.push({
      id: `guide:${share.memberId}`,
      kind: 'guide',
      name: share.name,
      place: { lat: share.location.lat, lng: share.location.lng },
      at: share.location.at,
    });
  }
  return out.filter((t, i) => out.findIndex((o) => o.id === t.id) === i);
}
