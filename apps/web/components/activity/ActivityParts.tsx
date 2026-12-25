'use client';

import {
  Clock,
  ExternalLink,
  Footprints,
  MapPin,
  Megaphone,
  Navigation,
  Phone,
  Ticket,
} from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import {
  briefingConfigSchema,
  customConfigSchema,
  freeTimeConfigSchema,
  gatheringConfigSchema,
  mealConfigSchema,
  pickText,
  ticketedConfigSchema,
  transportConfigSchema,
  type ActivityLocation,
} from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { ModuleArt, type BubbleTone } from '@/components/art/ModuleArt';
import { Badge } from '@/components/ui/Badge';
import type { LiveStatus, Timeline, TimelineActivity } from '@/lib/parse/timeline';
import { endOf, type Point } from '@/lib/trip/points';
import { ltr, route } from '@/lib/text/bidi';

/** "12:30–14:00", or "All day", in the trip's time zone, plus the member's local time if it differs. */
export function ActivityTime({
  activity,
  timeZone,
  withDate,
}: {
  activity: TimelineActivity;
  timeZone: string;
  withDate?: boolean;
}) {
  const t = useTranslations('journey');
  const format = useFormatter();
  if (activity.allDay) return <>{t('allDay')}</>;
  const start = new Date(activity.startAt);
  const time = activity.endAt
    ? format.dateTimeRange(start, new Date(activity.endAt), {
        hour: 'numeric',
        minute: '2-digit',
        timeZone,
      })
    : format.dateTime(start, { hour: 'numeric', minute: '2-digit', timeZone });
  const day = withDate
    ? `${format.dateTime(start, { weekday: 'short', day: 'numeric', month: 'short', timeZone })} · `
    : '';
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const differs =
    local !== timeZone &&
    format.dateTime(start, { hour: 'numeric', minute: '2-digit', timeZone: local }) !==
      format.dateTime(start, { hour: 'numeric', minute: '2-digit', timeZone });
  return (
    <>
      {day}
      {time}
      {differs ? (
        <span className="text-text-muted">
          {' '}
          (
          {t('yourTime', {
            time: format.dateTime(start, { hour: 'numeric', minute: '2-digit', timeZone: local }),
          })}
          )
        </span>
      ) : null}
    </>
  );
}

/** "Starts in 2 hours", "Happening now", "Ended". */
export function Countdown({ activity }: { activity: TimelineActivity }) {
  const t = useTranslations('journey');
  const format = useFormatter();
  const now = useNow({ updateInterval: 30_000 });
  const start = new Date(activity.startAt);
  if (activity.status === 'cancelled') return <Badge tone="danger">{t('cancelled')}</Badge>;
  if (endOf(activity) <= now.getTime())
    return <span className="text-sm text-text-muted">{t('ended')}</span>;
  if (start <= now) return <Badge tone="accent">{t('now')}</Badge>;
  return (
    <span className="inline-flex items-center gap-1 text-sm font-medium text-primary">
      <Clock aria-hidden className="size-4" />
      {format.relativeTime(start, now)}
    </span>
  );
}

const mapsQuery = (location: ActivityLocation) =>
  [location.name, location.address].filter(Boolean).join(', ');

/** The place, how to find it, and directions in the member's map app. No tiles needed (Q7). */
export function Directions({ location }: { location: ActivityLocation | null }) {
  const t = useTranslations('journey');
  if (!location) return null;
  const q = encodeURIComponent(mapsQuery(location));
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-start gap-2">
        <MapPin aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
        <span>
          <span className="block font-medium">{location.name}</span>
          {location.address ? (
            <span className="block text-sm text-text-muted">{location.address}</span>
          ) : null}
          {location.directionsNote ? (
            <span className="block text-sm">{location.directionsNote}</span>
          ) : null}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        <a
          href={`https://maps.apple.com/?q=${q}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-primary-soft px-4 text-sm font-medium text-on-primary-soft"
        >
          <Navigation aria-hidden className="size-4" />
          {t('appleMaps')}
        </a>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${q}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-primary-soft px-4 text-sm font-medium text-on-primary-soft"
        >
          <Navigation aria-hidden className="size-4" />
          {t('googleMaps')}
        </a>
      </div>
    </div>
  );
}

const statusKinds = ['ready', 'on_time', 'delayed', 'arrived', 'info'] as const;

/** A partner's or organizer's latest live update, such as "Table ready". */
export function LiveStatusChip({ status }: { status: LiveStatus | null }) {
  const t = useTranslations('journey');
  const tn = useTranslations('notifications.statusKinds');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  if (!status) return null;
  const kind = (statusKinds as readonly string[]).includes(status.kind)
    ? (status.kind as (typeof statusKinds)[number])
    : 'info';
  return (
    <p
      role="status"
      className="flex items-center gap-2 rounded-control bg-accent/15 px-3 py-2 text-sm"
    >
      <Megaphone aria-hidden className="size-4 shrink-0 text-accent" />
      <span className="flex-1">
        {status.by ? <strong>{status.by}: </strong> : null}
        {status.text ?? tn(kind)}
        {status.delayMinutes ? ` (${t('delay', { minutes: status.delayMinutes })})` : ''}
      </span>
      <span className="text-xs text-text-muted">
        {format.relativeTime(new Date(status.at), now)}
      </span>
    </p>
  );
}

/**
 * "Your part": the member's own situation first (docs/04-features.md#journey-view-p2--p3).
 * One or two short lines per module.
 */
export function YourPart({ point, timeline }: { point: Point; timeline: Timeline }) {
  const t = useTranslations('journey.yourPart');
  const tm = useTranslations('transportModes');
  const locale = useLocale();
  const format = useFormatter();
  const { activity } = point;
  const lines: string[] = [];

  if (!point.joined) lines.push(t('notJoined'));
  else if (activity.type === 'meal') {
    const config = mealConfigSchema.parse(activity.config);
    const value = point.choice?.value as
      { dishes?: Record<string, string>; alcohol?: string } | undefined;
    const dishes = config.courses
      .map((c) => c.dishes.find((d) => d.id === value?.dishes?.[c.id]))
      .filter(Boolean)
      .map((d) => pickText(d!.name, locale));
    if (dishes.length) lines.push(t('youChose', { dishes: dishes.join(' · ') }));
    if (value?.alcohol === 'no') lines.push(t('noAlcohol'));
    if (point.choice?.note) lines.push(t('kitchenNote'));
    const allergies = timeline.profile?.allergies ?? [];
    if (allergies.length && timeline.consent?.organizers) lines.push(t('needsNoted'));
  } else if (activity.type === 'transport') {
    const config = transportConfigSchema.parse(activity.config);
    lines.push([tm(config.mode), config.vehicle].filter(Boolean).join(' '));
    if (config.from || config.to) lines.push(route([config.from?.name, config.to?.name], locale));
  } else if (activity.type === 'ticketed') {
    const config = ticketedConfigSchema.parse(activity.config);
    const slot = config.slots.find(
      (s) => s.id === (point.choice?.value as { slotId?: string } | undefined)?.slotId,
    );
    if (slot)
      lines.push(
        t('yourSlot', {
          time: format.dateTime(new Date(slot.startAt), {
            hour: 'numeric',
            minute: '2-digit',
            timeZone: timeline.trip.timeZone,
          }),
        }),
      );
    if (config.groupTicketCode) lines.push(t('ticketReady'));
  } else if (activity.type === 'free_time') {
    if (point.pod) {
      lines.push(t('inPod', { pod: point.pod.title }));
      if (point.pod.meetingPoint) lines.push(t('meet', { place: point.pod.meetingPoint }));
    } else lines.push(t('noPod'));
  } else if (activity.type === 'gathering') {
    const config = gatheringConfigSchema.parse(activity.config);
    if (config.instructions) lines.push(pickText(config.instructions, locale));
  }

  if (!lines.length) return null;
  return (
    <div className="rounded-control bg-primary-soft/60 px-3 py-2 text-on-primary-soft">
      <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{t('title')}</p>
      {lines.map((line, i) => (
        <p key={i} className={i === 0 ? 'font-medium' : 'text-sm'}>
          {line}
        </p>
      ))}
    </div>
  );
}

const suggestionTones: BubbleTone[] = ['violet', 'sky', 'mint', 'sunset', 'rose'];

/** The module's own content: briefing text, checklists, the ticket pass, suggestions, menu overview. */
export function ModuleContent({ activity }: { activity: TimelineActivity }) {
  const t = useTranslations('journey');
  const td = useTranslations('difficulties');
  const locale = useLocale();
  switch (activity.type) {
    case 'briefing': {
      const c = briefingConfigSchema.safeParse(activity.config);
      return c.success ? (
        <p dir="auto" className="whitespace-pre-line leading-relaxed">
          {pickText(c.data.body, locale)}
        </p>
      ) : null;
    }
    case 'custom': {
      const c = customConfigSchema.parse(activity.config);
      return (
        <div className="flex flex-col gap-3">
          {c.body ? (
            <p dir="auto" className="whitespace-pre-line leading-relaxed">
              {pickText(c.body, locale)}
            </p>
          ) : null}
          {c.checklist.length ? (
            <ul className="list-inside list-disc">
              {c.checklist.map((item, i) => (
                <li key={i}>{pickText(item, locale)}</li>
              ))}
            </ul>
          ) : null}
        </div>
      );
    }
    case 'gathering': {
      const c = gatheringConfigSchema.parse(activity.config);
      return c.organizerPhone ? (
        <a
          href={`tel:${c.organizerPhone.replace(/[^+0-9]/g, '')}`}
          className="inline-flex min-h-11 items-center gap-2 font-medium text-primary"
        >
          <Phone aria-hidden className="size-4" />
          {t('callOrganizer', { phone: ltr(c.organizerPhone) })}
        </a>
      ) : null;
    }
    case 'transport': {
      const c = transportConfigSchema.parse(activity.config);
      return (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {c.vehicle ? (
            <>
              <dt className="text-text-muted">{t('vehicle')}</dt>
              <dd className="font-display text-2xl">{c.vehicle}</dd>
            </>
          ) : null}
          {c.operator ? (
            <>
              <dt className="text-text-muted">{t('operator')}</dt>
              <dd>{c.operator}</dd>
            </>
          ) : null}
          {c.from ? (
            <>
              <dt className="text-text-muted">{t('from')}</dt>
              <dd>{[c.from.name, c.from.address].filter(Boolean).join(', ')}</dd>
            </>
          ) : null}
          {c.to ? (
            <>
              <dt className="text-text-muted">{t('to')}</dt>
              <dd>{[c.to.name, c.to.address].filter(Boolean).join(', ')}</dd>
            </>
          ) : null}
          {c.bookingRef ? (
            <>
              <dt className="text-text-muted">{t('bookingRef')}</dt>
              <dd className="font-mono">{c.bookingRef}</dd>
            </>
          ) : null}
        </dl>
      );
    }
    case 'ticketed': {
      const c = ticketedConfigSchema.parse(activity.config);
      return (
        <div className="flex flex-col gap-3">
          {c.groupTicketCode ? (
            <div className="flex flex-col items-center gap-1 rounded-card bg-text px-4 py-5 text-center text-background">
              <Ticket aria-hidden className="size-6" />
              <span className="text-xs uppercase tracking-widest opacity-80">{t('ticket')}</span>
              <span className="select-all font-mono text-2xl font-bold tracking-wider">
                {c.groupTicketCode}
              </span>
            </div>
          ) : null}
          {c.venue ? <p className="font-medium">{c.venue}</p> : null}
          {c.ticketInfo ? <p className="text-sm">{pickText(c.ticketInfo, locale)}</p> : null}
          {c.whatToBring.length ? (
            <div>
              <h4 className="text-sm font-semibold">{t('whatToBring')}</h4>
              <ul className="list-inside list-disc text-sm">
                {c.whatToBring.map((item, i) => (
                  <li key={i}>{pickText(item, locale)}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      );
    }
    case 'free_time': {
      const c = freeTimeConfigSchema.parse(activity.config);
      return c.suggestions.length ? (
        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold">{t('suggestions')}</h4>
          <ul className="grid gap-2 sm:grid-cols-2">
            {c.suggestions.map((s, i) => (
              <li
                key={s.id}
                className="flex items-center gap-3 rounded-[1.25rem] bg-surface-raised p-2.5 shadow-card ring-1 ring-inset ring-border/60"
              >
                <Bubble
                  tone={suggestionTones[i % suggestionTones.length]!}
                  className="size-14 shrink-0"
                >
                  <ModuleArt kind={s.place ? 'pin' : 'binoculars'} />
                </Bubble>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
                  <p className="font-bold text-text">{pickText(s.title, locale)}</p>
                  {s.description ? (
                    <p dir="auto" className="line-clamp-2 text-text-muted">
                      {pickText(s.description, locale)}
                    </p>
                  ) : null}
                  <p className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-text-muted">
                    {s.durationMinutes ? (
                      <span className="inline-flex items-center gap-1">
                        <Clock aria-hidden className="size-3.5 text-[#14B8A6]" strokeWidth={2.4} />
                        {t('minutes', { count: s.durationMinutes })}
                      </span>
                    ) : null}
                    {s.difficulty ? (
                      <span className="inline-flex items-center gap-1">
                        <Footprints
                          aria-hidden
                          className="size-3.5 text-[#22C55E]"
                          strokeWidth={2.4}
                        />
                        {td(s.difficulty)}
                      </span>
                    ) : null}
                    {s.place?.name ? (
                      <span className="inline-flex items-center gap-1">
                        <MapPin aria-hidden className="size-3.5 text-[#8B5CF6]" strokeWidth={2.4} />
                        {s.place.name}
                      </span>
                    ) : null}
                  </p>
                  {s.url ? (
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-flex w-fit items-center gap-1 text-xs font-bold text-primary"
                    >
                      {t('moreInfo')}
                      <ExternalLink aria-hidden className="size-3" />
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null;
    }
    case 'meal': {
      const c = mealConfigSchema.parse(activity.config);
      return c.restaurant ? (
        <p className="text-sm">
          <span className="font-medium">{c.restaurant.name}</span>
          {c.restaurant.phone ? ` · ${c.restaurant.phone}` : ''}
        </p>
      ) : null;
    }
  }
}
