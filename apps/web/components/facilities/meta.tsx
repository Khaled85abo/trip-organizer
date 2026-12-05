'use client';

import {
  Armchair,
  ArrowUpDown,
  BriefcaseMedical,
  Car,
  Check,
  CircleDashed,
  CircleHelp,
  Droplet,
  Ear,
  Footprints,
  HandHelping,
  HeartPulse,
  Pill,
  PersonWheelchair,
  PersonWheelchairMobility,
  PlugZap,
  Refrigerator,
  Stethoscope,
  Toilet,
  Umbrella,
  VolumeOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  facilityGroups,
  type FacilityGroup,
  type FacilityKind,
  type FacilityStatus,
} from '@trip-organizer/shared';
import { cx } from '@/lib/cx';

/** Facilities' icons and tints, in the style of design/'s tinted rows. */
export const facilityIcons: Record<FacilityKind, LucideIcon> = {
  stepFree: PersonWheelchair,
  elevator: ArrowUpDown,
  seating: Armchair,
  shortWalk: Footprints,
  parking: Car,
  wheelchairLoan: PersonWheelchairMobility,
  toilet: Toilet,
  accessibleToilet: Toilet,
  shelter: Umbrella,
  water: Droplet,
  quietRoom: VolumeOff,
  firstAid: BriefcaseMedical,
  defibrillator: HeartPulse,
  medicalCare: Stethoscope,
  pharmacy: Pill,
  fridge: Refrigerator,
  power: PlugZap,
  hearingLoop: Ear,
  assistance: HandHelping,
};

const groupTints: Record<FacilityGroup, string> = {
  moving: 'bg-[#E0F0FF] text-[#2563EB]',
  comfort: 'bg-[#E3F6E5] text-[#15803D]',
  health: 'bg-[#FFE4E6] text-[#E11D48]',
  help: 'bg-[#EDE9FE] text-[#7C3AED]',
};

export function groupOf(kind: FacilityKind): FacilityGroup {
  return (Object.keys(facilityGroups) as FacilityGroup[]).find((g) =>
    (facilityGroups[g] as readonly FacilityKind[]).includes(kind),
  )!;
}

export function FacilityIcon({ kind, className }: { kind: FacilityKind; className?: string }) {
  const Icon = facilityIcons[kind];
  return (
    <span
      aria-hidden
      className={cx(
        'relative grid size-10 shrink-0 place-items-center rounded-pill',
        groupTints[groupOf(kind)],
        className,
      )}
    >
      <Icon className="size-5" strokeWidth={2.2} />
      {kind === 'accessibleToilet' ? (
        // The accessible toilet: the toilet with a small wheelchair badge.
        <span className="absolute -bottom-0.5 -end-0.5 grid size-[45%] place-items-center rounded-pill bg-[#2563EB] text-white ring-2 ring-surface-raised">
          <PersonWheelchair className="!size-[70%]" strokeWidth={2.6} />
        </span>
      ) : null}
    </span>
  );
}

export type ShownStatus = FacilityStatus | 'unknown';

const statusStyle: Record<ShownStatus, { Icon: LucideIcon; className: string }> = {
  yes: {
    Icon: Check,
    className:
      'bg-[color-mix(in_srgb,var(--color-success)_16%,var(--color-surface-raised))] text-text',
  },
  limited: {
    Icon: CircleDashed,
    className:
      'bg-[color-mix(in_srgb,var(--color-warning)_20%,var(--color-surface-raised))] text-text',
  },
  no: {
    Icon: X,
    className: 'bg-surface-sunken text-text',
  },
  unknown: {
    Icon: CircleHelp,
    className: 'bg-surface-sunken text-text-muted',
  },
};

const statusIconColour: Record<ShownStatus, string> = {
  yes: 'text-success',
  limited: 'text-warning',
  no: 'text-text-muted',
  unknown: 'text-text-muted',
};

/** "Available", "Limited", "Not available" or "Not described", with its glyph. */
export function StatusPill({ status, className }: { status: ShownStatus; className?: string }) {
  const t = useTranslations('facilities.status');
  const { Icon, className: tone } = statusStyle[status];
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center gap-1 rounded-pill px-2.5 py-1 text-xs font-bold',
        tone,
        className,
      )}
    >
      <Icon aria-hidden className={cx('size-3.5', statusIconColour[status])} strokeWidth={3} />
      {t(status)}
    </span>
  );
}

/** Just the glyph, for the overview's compact grid. Labelled by the caller. */
export function StatusGlyph({ status }: { status: ShownStatus }) {
  const { Icon, className } = statusStyle[status];
  return (
    <span aria-hidden className={cx('grid size-7 place-items-center rounded-pill', className)}>
      <Icon className={cx('size-4', statusIconColour[status])} strokeWidth={3} />
    </span>
  );
}
