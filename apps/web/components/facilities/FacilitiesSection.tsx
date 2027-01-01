'use client';

import { ChevronRight, Route } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  facilityAt,
  facilityKinds,
  facilitiesFor,
  needsOf,
  type ActivityFacilities,
  type FacilityEntry,
  type FacilityKind,
  type GeoPoint,
  type TravelProfile,
} from '@trip-organizer/shared';
import { NearestToilet } from '@/components/map/Nearby';
import { Link } from '@/i18n/navigation';
import { FacilityIcon, StatusPill, type ShownStatus } from './meta';

/** Whether this member needs a toilet close by and no organizer has said where one is. */
export function needsToilet(
  facilities: ActivityFacilities | null,
  profile: TravelProfile | null,
): boolean {
  return (
    profile?.accessibility.restrooms === true &&
    !facilityAt(facilities, 'toilet') &&
    !facilityAt(facilities, 'accessibleToilet')
  );
}

/**
 * A step's facilities for the member looking at it
 * (docs/04-features.md#facilities-for-access-and-health). What their own
 * needs call for comes first, described or not; the rest follows. The needs
 * come from the member's own profile, on their device: nothing is sent.
 */
export function FacilitiesSection({
  tripId,
  geo = null,
  facilities,
  profile,
}: {
  tripId: string;
  /** Where the step is, to find a toilet nearby when none is described. */
  geo?: GeoPoint | null;
  facilities: ActivityFacilities | null;
  profile: TravelProfile | null;
}) {
  const t = useTranslations('facilities');
  const mine = facilitiesFor(needsOf(profile?.accessibility));
  const described = facilities?.items ?? [];
  const others = facilityKinds.filter(
    (kind) => !mine.includes(kind) && described.some((e) => e.kind === kind),
  );
  const hasWalk = facilities?.terrain || facilities?.walkMeters;
  if (!mine.length && !described.length && !hasWalk && !facilities?.note) return null;

  return (
    <section aria-labelledby="facilities" className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <h3 id="facilities" className="text-2xl font-extrabold text-text">
            {t('sectionTitle')}
          </h3>
          <p className="text-text-muted">{t('sectionHint')}</p>
        </div>
      </div>
      <div className="card flex flex-col gap-4 p-4 sm:p-5">
        {hasWalk ? (
          <p className="flex items-center gap-3 font-semibold text-text">
            <span
              aria-hidden
              className="grid size-10 shrink-0 place-items-center rounded-pill bg-[#FFF1DB] text-[#B45309]"
            >
              <Route className="size-5" strokeWidth={2.2} />
            </span>
            {[
              facilities?.terrain ? t(`terrains.${facilities.terrain}`) : null,
              facilities?.walkMeters ? t('walk', { meters: facilities.walkMeters }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        ) : null}

        {mine.length ? (
          <div className="flex flex-col gap-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary">
              {t('mattersToYou')}
            </h4>
            <ul className="flex flex-col divide-y divide-border/60">
              {mine.map((kind) => (
                <FacilityRow key={kind} kind={kind} entry={facilityAt(facilities, kind)} />
              ))}
            </ul>
            {needsToilet(facilities, profile) ? <NearestToilet geo={geo} /> : null}
          </div>
        ) : null}

        {others.length ? (
          <div className="flex flex-col gap-2">
            {mine.length ? (
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-text-muted">
                {t('alsoHere')}
              </h4>
            ) : null}
            <ul className="flex flex-col divide-y divide-border/60">
              {others.map((kind) => (
                <FacilityRow key={kind} kind={kind} entry={facilityAt(facilities, kind)} />
              ))}
            </ul>
          </div>
        ) : null}

        {!described.length && mine.length ? (
          <p className="text-sm text-text-muted">{t('noneDescribed')}</p>
        ) : null}
        {facilities?.note ? <p className="leading-relaxed">{facilities.note}</p> : null}

        <Link
          href={`/trips/${tripId}/facilities`}
          className="inline-flex items-center gap-1 self-start rounded-pill text-sm font-bold text-primary hover:underline"
        >
          {t('seeTrip')}
          <ChevronRight aria-hidden className="size-4 rtl:-scale-x-100" />
        </Link>
      </div>
    </section>
  );
}

export function FacilityRow({
  kind,
  entry,
}: {
  kind: FacilityKind;
  entry: FacilityEntry | undefined;
}) {
  const t = useTranslations('facilities');
  const status: ShownStatus = entry?.status ?? 'unknown';
  const details = [
    entry?.distanceMeters ? t('distance', { meters: entry.distanceMeters }) : null,
    entry?.note ?? null,
  ].filter(Boolean);
  return (
    <li className="flex items-center gap-3 py-2.5">
      <FacilityIcon kind={kind} />
      <div className="min-w-0 flex-1">
        <p className="font-bold leading-tight text-text">{t(`kinds.${kind}`)}</p>
        {details.length ? (
          <p className="text-sm leading-snug text-text-muted">{details.join(' · ')}</p>
        ) : null}
      </div>
      <StatusPill status={status} />
    </li>
  );
}
