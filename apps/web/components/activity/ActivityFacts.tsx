'use client';

import {
  Bus,
  Clock,
  FileText,
  Flag,
  HeartHandshake,
  Info,
  MapPin,
  Route,
  Store,
  Ticket,
  Toilet,
  TriangleAlert,
  Users,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import {
  facilityGaps,
  freeTimeConfigSchema,
  gatheringConfigSchema,
  mealConfigSchema,
  needsOf,
  pickText,
  ticketedConfigSchema,
  transportConfigSchema,
} from '@trip-organizer/shared';
import { needsToilet } from '@/components/facilities/FacilitiesSection';
import { AppIcon } from '@/components/icons/AppIcon';
import type { AppIconName } from '@/components/icons/catalog';
import { EssentialIcon, useDistanceText, useNearestToilet } from '@/components/map/Nearby';
import { geoOf } from '@/components/map/routes';
import { cx } from '@/lib/cx';
import type { Timeline } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';
import { ActivityTime } from './ActivityParts';
import { route } from '@/lib/text/bidi';

/**
 * The icon colours of design/'s fact rows: a blue menu, a red allergy
 * warning, a teal clock, a violet pin. Fixed hues, drawn as filled glyphs
 * with a light stroke; the label beside each one carries the meaning.
 */
const hues = {
  blue: '#3B7BF0',
  red: '#E5484D',
  orange: '#F59E0B',
  teal: '#14B8A6',
  violet: '#7C5CFC',
  pink: '#EC4899',
} as const;

export type FactHue = keyof typeof hues;

export interface Fact {
  key: string;
  /** The library's icon, for the activity page's table (components/icons). */
  /** From the library, or its own where the library has none. */
  icon: AppIconName | ReactElement;
  /** The small glyph, for the Journey card's lines (below the library's 24 px). */
  Icon: LucideIcon;
  hue: keyof typeof hues;
  label: string;
  value: ReactNode;
  /** A glyph of lines only, which filling would spoil. */
  outline?: boolean;
  /** Where tapping the row leads, if anywhere. */
  href?: string;
}

export function FactIcon({
  Icon,
  hue,
  outline = false,
  className,
}: {
  Icon: LucideIcon;
  hue: keyof typeof hues;
  outline?: boolean;
  className?: string;
}) {
  return (
    <Icon
      aria-hidden
      className={cx('shrink-0', className)}
      fill={outline ? 'none' : hues[hue]}
      stroke={outline ? hues[hue] : '#FFFFFF'}
      strokeWidth={outline ? 2.75 : 2}
    />
  );
}

/**
 * An outline glyph (a link, an envelope) on a round dot in the same hues, like
 * design/'s blue "i": for icons that do not read well filled.
 */
export function FactDot({
  Icon,
  hue,
  className,
}: {
  Icon: LucideIcon;
  hue: FactHue;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cx(
        'grid size-8 shrink-0 place-items-center rounded-pill text-white shadow-[inset_0_1px_0_#ffffff59,0_4px_10px_-4px_#0000004d]',
        className,
      )}
      style={{ backgroundColor: hues[hue] }}
    >
      <Icon className="size-4" strokeWidth={2.5} />
    </span>
  );
}

/** The few facts that matter most about a point, for the member who is looking. */
export function useActivityFacts(point: Point, timeline: Timeline): Fact[] {
  const t = useTranslations('journey');
  const tf = useTranslations('journey.facts');
  const ta = useTranslations('allergens');
  const tm = useTranslations('transportModes');
  const tfa = useTranslations('facilities');
  const tw = useTranslations('wifi');
  const tn = useTranslations('nearby');
  const locale = useLocale();
  const { activity } = point;
  const distance = useDistanceText();
  const toilet = useNearestToilet(
    geoOf(activity),
    point.phase !== 'past' &&
      activity.status !== 'cancelled' &&
      needsToilet(activity.facilities, timeline.profile),
  );
  const facts: Fact[] = [];

  switch (activity.type) {
    case 'meal': {
      const config = mealConfigSchema.safeParse(activity.config);
      if (!config.success) break;
      const value = point.choice?.value as { dishes?: Record<string, string> } | undefined;
      const dishes = config.data.courses
        .map((c) => c.dishes.find((d) => d.id === value?.dishes?.[c.id]))
        .filter(Boolean)
        .map((d) => pickText(d!.name, locale));
      facts.push({
        key: 'menu',
        icon: 'menu',
        Icon: FileText,
        hue: 'blue',
        label: tf('menu'),
        value: dishes.length ? dishes.join(' · ') : tf('notChosen'),
      });
      const allergies = timeline.profile?.allergies ?? [];
      facts.push({
        key: 'allergies',
        icon: 'allergies',
        Icon: TriangleAlert,
        hue: 'red',
        label: tf('allergies'),
        value: allergies.length
          ? allergies.map((a) => ta(`codes.${a.code}` as 'codes.fish')).join(', ')
          : tf('none'),
      });
      if (config.data.restaurant?.name && !activity.location?.name)
        facts.push({
          key: 'restaurant',
          icon: 'restaurant',
          Icon: Store,
          hue: 'violet',
          label: tf('restaurant'),
          value: config.data.restaurant.name,
        });
      break;
    }
    case 'transport': {
      const config = transportConfigSchema.safeParse(activity.config);
      if (!config.success) break;
      facts.push({
        key: 'vehicle',
        icon: 'transport',
        Icon: Bus,
        hue: 'blue',
        label: tm(config.data.mode),
        value: [config.data.operator, config.data.vehicle].filter(Boolean).join(' ') || '—',
      });
      if (config.data.from || config.data.to)
        facts.push({
          key: 'route',
          icon: 'trip-route',
          Icon: Route,
          hue: 'orange',
          label: tf('route'),
          value: route([config.data.from?.name, config.data.to?.name], locale),
        });
      if (config.data.bookingRef)
        facts.push({
          key: 'booking',
          icon: 'boarding-pass',
          Icon: Ticket,
          hue: 'pink',
          label: t('bookingRef'),
          value: <span className="font-mono">{config.data.bookingRef}</span>,
        });
      break;
    }
    case 'free_time': {
      if (!freeTimeConfigSchema.safeParse(activity.config).success) break;
      facts.push({
        key: 'group',
        icon: 'profile',
        Icon: Users,
        hue: 'blue',
        label: tf('group'),
        value: point.pod ? point.pod.title : tf('noGroup'),
      });
      if (point.pod?.meetingPoint)
        facts.push({
          key: 'meet',
          icon: 'directions',
          Icon: Flag,
          hue: 'orange',
          label: tf('meet'),
          value: point.pod.meetingPoint,
        });
      break;
    }
    case 'ticketed': {
      const config = ticketedConfigSchema.safeParse(activity.config);
      if (!config.success) break;
      if (config.data.groupTicketCode)
        facts.push({
          key: 'ticket',
          icon: 'activities',
          Icon: Ticket,
          hue: 'pink',
          label: t('ticket'),
          value: tf('ticketReady'),
        });
      if (config.data.venue && !activity.location?.name)
        facts.push({
          key: 'venue',
          icon: 'map',
          Icon: MapPin,
          hue: 'violet',
          label: tf('venue'),
          value: config.data.venue,
        });
      break;
    }
    case 'gathering': {
      const config = gatheringConfigSchema.safeParse(activity.config);
      if (config.success && config.data.instructions)
        facts.push({
          key: 'note',
          icon: 'travel-info',
          Icon: Info,
          hue: 'blue',
          label: tf('note'),
          value: pickText(config.data.instructions, locale),
        });
      break;
    }
  }

  // A facility this member needs that the step lacks or only partly has.
  const gaps = facilityGaps(activity.facilities, needsOf(timeline.profile?.accessibility)).filter(
    (g) => g.status !== 'unknown',
  );
  if (gaps.length)
    facts.push({
      key: 'access',
      icon: 'help',
      Icon: HeartHandshake,
      hue: 'pink',
      label: tf('access'),
      value: gaps
        .map((g) => `${tfa(`kinds.${g.kind}`)}: ${tfa(`status.${g.status}`).toLowerCase()}`)
        .join(' · '),
      href: `/trips/${timeline.trip.id}/activity/${activity.id}#facilities`,
    });

  if (toilet)
    facts.push({
      key: 'toilet',
      icon: <EssentialIcon kind="toilet" className="size-6 justify-self-center" />,
      Icon: Toilet,
      outline: true,
      hue: 'violet',
      label: tn('kinds.toilet'),
      value: distance(toilet.metres),
      href: `/trips/${timeline.trip.id}/activity/${activity.id}#facilities`,
    });

  facts.push({
    key: 'time',
    icon: 'schedule',
    Icon: Clock,
    hue: 'teal',
    label: tf('time'),
    value: <ActivityTime activity={activity} timeZone={timeline.trip.timeZone} />,
  });
  if (activity.location?.name)
    facts.push({
      key: 'place',
      icon: 'map',
      Icon: MapPin,
      hue: 'violet',
      label: tf('place'),
      value: activity.location.name,
    });
  if (activity.wifi && activity.status !== 'cancelled')
    facts.push({
      key: 'wifi',
      icon: 'wifi',
      Icon: Wifi,
      outline: true,
      hue: 'blue',
      label: tw('title'),
      value: <bdi>{activity.wifi.name}</bdi>,
      href: `/trips/${timeline.trip.id}/activity/${activity.id}#wifi`,
    });
  return facts;
}

/**
 * Facts as short lines ("Menu: Grilled salmon"). `compact` is the Journey's
 * focus card: smaller type and icons, and each fact kept to two lines.
 */
export function FactLines({
  facts,
  max = 5,
  compact,
}: {
  facts: Fact[];
  max?: number;
  compact?: boolean;
}) {
  return (
    <ul className={cx('flex flex-col', compact ? 'gap-1.5' : 'gap-2')}>
      {facts.slice(0, max).map((f) => (
        <li
          key={f.key}
          className={cx(
            'flex items-start leading-snug',
            compact ? 'gap-2 text-[0.8125rem]' : 'gap-2.5 text-sm',
          )}
        >
          <FactIcon
            Icon={f.Icon}
            hue={f.hue}
            outline={f.outline}
            className={compact ? 'size-4' : 'size-5'}
          />
          <span className={cx('min-w-0', compact && 'line-clamp-2')}>
            <span className="text-text-muted">{f.label}: </span>
            <span className="font-semibold text-text">{f.value}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Facts as a labelled table with dividers, for the activity page. */
export function FactTable({ facts }: { facts: Fact[] }) {
  return (
    <dl className="card divide-y divide-border/80 px-4 py-1 sm:px-5">
      {facts.map((f) => (
        <div
          key={f.key}
          className="grid grid-cols-[1.75rem_minmax(5rem,0.8fr)_1.6fr] items-center gap-x-3 py-3"
        >
          {typeof f.icon === 'string' ? <AppIcon name={f.icon} size="xs" /> : f.icon}
          <dt className="text-sm text-text-muted">{f.label}</dt>
          <dd className="min-w-0 font-semibold text-text">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}
