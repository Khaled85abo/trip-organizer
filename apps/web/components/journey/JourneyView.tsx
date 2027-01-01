'use client';

import { Ban, BellDot, Check, ChevronRight, Clock, LocateFixed, Sparkles } from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { pickText, utcToZonedDate } from '@trip-organizer/shared';
import { ActionPanel, useActionTitle } from '@/components/actions/ActionPanel';
import { FactLines, useActivityFacts } from '@/components/activity/ActivityFacts';
import { LiveStatusChip } from '@/components/activity/ActivityParts';
import { ModuleIcon } from '@/components/activity/ModuleIcon';
import { Bubble } from '@/components/art/Bubble';
import { activityArt, activityTone, ModuleArt } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link, useRouter } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import { useMarkSeen, useTimeline, type Timeline } from '@/lib/parse/timeline';
import { useSimpleView } from '@/lib/simple/useSimpleView';
import { isTalkTime } from '@/lib/day/talk';
import { focusAmong, useTripFocus } from '@/lib/trip/focus';
import { buildPoints, initialFocus, tripLevelOpen, type Point } from '@/lib/trip/points';
import { JourneyGlass, StepWeatherPill } from '@/components/weather/TripChrome';
import { useWeatherScene } from '@/components/weather/WeatherSceneProvider';
import { HomeCard } from '@/components/atHome/HomeCard';
import { DayLineCard } from '@/components/book/DayLineCard';
import { DayCard } from '@/components/day/DayCard';
import { AdventCalendar } from '@/components/quietHelpers/AdventCalendar';
import { MedicineCard } from '@/components/quietHelpers/MedicineCard';
import { MoodCard } from '@/components/quietHelpers/MoodCard';
import { SimpleView } from '@/components/quietHelpers/SimpleView';
import { CapsuleCard } from '@/components/moments/CapsuleCard';
import { PrayerCard } from '@/components/prayer/PrayerCard';
import { TalkLine } from '@/components/talk/Talk';
import { PushOffer } from '@/components/notifications/PushOffer';
import { WishOffer } from '@/components/wishes/WishOffer';
import { DayPager, type DayPagerHandle, type PathDay, type PointLook } from './DayPager';

const IDLE_MS = 5_000;

export function JourneyScreen({ tripId, focus }: { tripId: string; focus?: string }) {
  const t = useTranslations('journey');
  const { data, isPending } = useTimeline(tripId);
  const [simple] = useSimpleView();
  if (isPending) return <Skeleton className="h-[60dvh] rounded-card" />;
  // A failed refresh keeps what was loaded (offline, say): only nothing at all is an error.
  if (!data) return <EmptyState title={t('loadError')} />;
  if (simple) return <SimpleView timeline={data} requested={focus} />;
  if (!data.activities.length) {
    return (
      <EmptyState
        illustration={<ModuleArt kind="binoculars" live />}
        title={t('emptyTitle')}
        body={data.me.isOrganizer ? t('emptyOrganizer') : t('emptyMember')}
      >
        {data.me.isOrganizer ? (
          <Button asChild>
            <Link href={`/trips/${tripId}/plan`}>{t('startPlanning')}</Link>
          </Button>
        ) : (
          <WishOffer trip={data.trip} />
        )}
      </EmptyState>
    );
  }
  return (
    <>
      <div className="mb-3 flex flex-col gap-3 empty:hidden">
        <MedicineCard timeline={data} />
        <HomeCard timeline={data} />
        <PrayerCard timeline={data} />
        <AdventCalendar timeline={data} />
        <DayCard timeline={data} />
        <MoodCard tripId={tripId} memberId={data.me.memberId} />
        <DayLineCard trip={data.trip} otherwise={<CapsuleCard trip={data.trip} />} />
        <PushOffer trip={data.trip} otherwise={<WishOffer trip={data.trip} />} />
      </div>
      <JourneyView timeline={data} requested={focus} />
    </>
  );
}

function stateLabel(point: Point, t: ReturnType<typeof useTranslations<'journey'>>) {
  if (point.badge === 'cancelled') return t('state.cancelled');
  if (point.skipped) return t('state.skipped');
  if (point.open.length) return t('state.action', { count: point.open.length });
  if (point.badge === 'done') return t('state.done');
  return '';
}

/** One day of the trip: a page of the Journey view, its points in time order. */
type Day = PathDay<Point>;

function groupDays(points: Point[], firstDay: string): Day[] {
  const out: Day[] = [];
  for (const point of points) {
    const last = out.at(-1);
    if (last?.day === point.day) last.items.push(point);
    else out.push({ day: point.day, n: 0, items: [point] });
  }
  const origin = Date.parse(`${firstDay}T00:00:00Z`);
  out.forEach((d, i) => {
    const n = Math.round((Date.parse(`${d.day}T00:00:00Z`) - origin) / 86_400_000) + 1;
    d.n = n >= 1 ? n : i + 1;
  });
  return out;
}

/** Where a day opens: on what is happening now or next, else at its start; a day gone by, at its end. */
function naturalFocus(day: Day, autoTarget: string | undefined): string {
  if (autoTarget && day.items.some((p) => p.activity.id === autoTarget)) return autoTarget;
  const over = day.items.every((p) => p.phase === 'past');
  return (over ? day.items.at(-1) : day.items[0])!.activity.id;
}

/**
 * The member's trip, after design/: one page per day that the member swipes
 * between, each a path of illustrated points (see DayPager). The point in
 * focus shows its card: the facts that matter to the member and what still
 * needs them, answered in a sheet without leaving the path.
 */
function JourneyView({ timeline, requested }: { timeline: Timeline; requested?: string }) {
  const t = useTranslations('journey');
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();
  const now = useNow({ updateInterval: 60_000 });
  const reduced = useReducedMotionPreference();
  const markSeen = useMarkSeen(timeline.trip.id);
  const actionTitle = useActionTitle();
  const tz = timeline.trip.timeZone;

  const points = useMemo(() => buildPoints(timeline, now), [timeline, now]);
  const autoTarget = points[initialFocus(points, utcToZonedDate(now, tz))]?.activity.id;
  const firstDay = utcToZonedDate(new Date(timeline.trip.startDate), tz);
  const days = useMemo(() => groupDays(points, firstDay), [points, firstDay]);
  const dayOf = (id: string | undefined) => points.find((p) => p.activity.id === id)?.day;
  // The day last looked at here or on the map, shared through the trip's layout.
  const shared = useTripFocus();
  const remembered = focusAmong(
    shared,
    days.map((d) => d.day),
  );

  // Opens on a step asked for (a notification, a link), else where the member was, else now.
  const [currentDay, setCurrentDay] = useState(
    () => dayOf(requested) ?? remembered?.day ?? dayOf(autoTarget) ?? days[0]!.day,
  );
  // The point in focus on each day, so a day keeps its place while the member looks at another.
  const [chosen, setChosen] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      days.map((d) => {
        const has = (id: string | null | undefined) => d.items.some((p) => p.activity.id === id);
        if (has(requested)) return [d.day, requested!];
        if (d.day === remembered?.day && has(remembered.stop)) return [d.day, remembered.stop!];
        return [d.day, naturalFocus(d, autoTarget)];
      }),
    ),
  );
  const focusOn = (d: Day) => {
    const id = chosen[d.day];
    return id && d.items.some((p) => p.activity.id === id) ? id : naturalFocus(d, autoTarget);
  };
  // A day that lost its last point gives way to the next one, or the last.
  const found = days.findIndex((d) => d.day >= currentDay);
  const index = found >= 0 ? found : days.length - 1;
  const today = days[index]!;

  const pager = useRef<DayPagerHandle>(null);
  const lastInteraction = useRef(0);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);

  const interact = useCallback(() => {
    lastInteraction.current = Date.now();
  }, []);

  /** Focuses a point on any day; another day slides in with the point already in place. */
  const goToPoint = (id: string, smooth = true) => pager.current?.goToPoint(id, smooth);

  // Live: when the next activity starts, advance gently, only if the member has been idle.
  const lastAuto = useRef(autoTarget);
  const advance = useEffectEvent((id: string) => {
    if (reduced || Date.now() - lastInteraction.current < IDLE_MS) return;
    goToPoint(id, true);
  });
  useEffect(() => {
    if (!autoTarget || autoTarget === lastAuto.current) return;
    lastAuto.current = autoTarget;
    advance(autoTarget);
  }, [autoTarget]);

  // Leaving the view counts as having seen what changed.
  useEffect(() => {
    const memberId = timeline.me.memberId;
    return () => void markSeen(memberId);
  }, [markSeen, timeline.me.memberId]);

  const openCount = points.reduce((n, p) => n + p.open.length, 0) + tripLevelOpen(timeline).length;
  // Choices (a dish, how to travel, a time slot) get a chip each, so they are hard to miss.
  const choices = points.flatMap((p) =>
    p.open.filter((a) => a.kind === 'choose').map((action) => ({ point: p, action })),
  );
  const otherOpen = openCount - choices.length;
  const firstOpen = points.find((p) => p.open.some((a) => a.kind !== 'choose'));
  const awayFromNow = autoTarget && focusOn(today) !== autoTarget;
  const changes = timeline.changes.filter((c) => c.kind !== 'partner_status' || c.activityId);
  const titleOf = new Map(timeline.activities.map((a) => [a.id, pickText(a.title, locale)]));

  // The step in focus sets My Trip's weather, once the path settles (docs/plans/weather-scenes.md, 3.3).
  const scene = useWeatherScene();
  const publishWeather = scene?.publish;
  const weatherFor = scene?.weatherFor;
  const focusedStep = focusOn(today);
  useEffect(() => {
    publishWeather?.(focusedStep);
  }, [publishWeather, focusedStep]);
  // The day and step in view are where the map opens.
  const shareFocus = shared?.setFocus;
  useEffect(() => {
    shareFocus?.({ day: today.day, stop: focusedStep });
  }, [shareFocus, today.day, focusedStep]);
  useEffect(() => () => publishWeather?.(null), [publishWeather]);

  const renderPoint = (point: Point, { focused, near }: { focused: boolean; near: boolean }) => {
    const title = pickText(point.activity.title, locale);
    const time = point.activity.allDay
      ? t('allDayShort')
      : format.dateTime(new Date(point.activity.startAt), {
          hour: 'numeric',
          minute: '2-digit',
          timeZone: tz,
        });
    const muted = point.phase === 'past' || point.badge === 'cancelled' || point.skipped;
    const look: PointLook = {
      label: [
        title,
        point.activity.allDay
          ? t('allDay')
          : format.dateTime(new Date(point.activity.startAt), {
              weekday: 'long',
              hour: 'numeric',
              minute: '2-digit',
              timeZone: tz,
            }),
        stateLabel(point, t),
      ]
        .filter(Boolean)
        .join(', '),
      phase: point.phase,
      bubble: (
        <Bubble
          tone={activityTone(point.activity)}
          active={focused && !muted}
          muted={muted && !focused}
          className="size-[5.75rem] sm:size-[6.5rem]"
        >
          {/* Only the point in focus comes alive: the boat sails, the rest rest. */}
          <ModuleArt kind={activityArt(point.activity)} live={focused && !muted} />
        </Bubble>
      ),
      badge: <PointBadge point={point} />,
      caption: (
        <span
          className={cx(
            'glass flex max-w-[min(18rem,80vw)] items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-sm',
            point.changed && 'ring-2 ring-accent/70',
          )}
        >
          <span className="shrink-0 tabular-nums text-text-muted">{time}</span>
          <span aria-hidden className="text-text-muted">
            ·
          </span>
          <span
            className={cx(
              'truncate font-bold text-text',
              point.activity.status === 'cancelled' && 'line-through decoration-2',
            )}
          >
            {title}
          </span>
        </span>
      ),
      focusCaption: <PhasePill point={point} />,
      card: near ? (
        <div className="relative">
          <StepWeatherPill weather={weatherFor?.(point.activity) ?? null} />
          <FocusCard point={point} timeline={timeline} />
        </div>
      ) : null,
    };
    return look;
  };

  return (
    <JourneyGlass>
      <div className="-mb-36 flex flex-col gap-3">
        {openCount || changes.length ? (
          <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {choices.length ? (
              <ul aria-label={t('choicesWaiting')} className="contents">
                {choices.map(({ point, action }) => (
                  <li key={action.id} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => goToPoint(point.activity.id)}
                      className="glass flex items-center gap-2.5 rounded-pill py-1.5 ps-1.5 pe-4 text-start shadow-card ring-1 ring-inset ring-primary/40 transition-transform active:scale-[0.98]"
                    >
                      <Bubble tone={activityTone(point.activity)} className="size-9 shrink-0">
                        <ModuleArt kind={activityArt(point.activity)} />
                      </Bubble>
                      <span className="flex flex-col leading-tight">
                        <span className="text-sm font-bold text-text">
                          {actionTitle(action, point.activity)}
                        </span>
                        <span className="text-xs text-text-muted">
                          {action.deadline
                            ? t('choiceBy', {
                                activity: pickText(point.activity.title, locale),
                                when: format.dateTime(new Date(action.deadline), {
                                  weekday: 'short',
                                  hour: 'numeric',
                                  minute: '2-digit',
                                  timeZone: tz,
                                }),
                              })
                            : pickText(point.activity.title, locale)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {otherOpen ? (
              <Button
                className="shrink-0"
                onClick={() => {
                  if (firstOpen) goToPoint(firstOpen.activity.id);
                  else router.push(`/trips/${timeline.trip.id}/todo`);
                }}
              >
                <BellDot aria-hidden className="size-4" />
                {choices.length
                  ? t('moreNeedsYou', { count: otherOpen })
                  : t('needsYou', { count: otherOpen })}
              </Button>
            ) : null}
            {changes.length ? (
              <Button
                variant="secondary"
                className="shrink-0"
                onClick={() => setWhatsNewOpen(true)}
                aria-label={t('whatsNew', { count: changes.length })}
              >
                <Sparkles aria-hidden className="size-4" />
                {t('whatsNewShort', { count: changes.length })}
              </Button>
            ) : null}
          </div>
        ) : null}

        <DayPager
          ref={pager}
          days={days}
          index={index}
          focusOf={focusOn}
          getId={(p) => p.activity.id}
          renderPoint={renderPoint}
          onActivate={(p) => router.push(`/trips/${timeline.trip.id}/activity/${p.activity.id}`)}
          onDayChange={setCurrentDay}
          onFocusChange={(day, id) => setChosen((c) => (c[day] === id ? c : { ...c, [day]: id }))}
          onInteract={interact}
          listLabel={t('label')}
          sideButton={
            awayFromNow ? (
              <IconButton
                floating
                label={t('jumpToNow')}
                icon={<LocateFixed className="size-[1.125rem]" strokeWidth={1.75} />}
                className="pointer-events-auto justify-self-start shadow-card motion-safe:animate-[fade-in_200ms_ease-out]"
                onClick={() => goToPoint(autoTarget)}
              />
            ) : undefined
          }
        />
        <Dialog
          open={whatsNewOpen}
          onOpenChange={(open) => {
            setWhatsNewOpen(open);
            if (!open) void markSeen(timeline.me.memberId);
          }}
          title={t('whatsNewTitle')}
          closeLabel={t('gotIt')}
          footer={
            <Button onClick={() => setWhatsNewOpen(false)}>
              <Check aria-hidden className="size-4" />
              {t('gotIt')}
            </Button>
          }
        >
          <ul className="flex flex-col gap-3">
            {changes.map((c) => (
              <li key={c.id} className="card flex flex-col gap-0.5 px-4 py-3">
                <span className="font-semibold">
                  {t(
                    `changes.${(['created', 'updated', 'deleted', 'cancelled', 'partner_status'].includes(c.kind) ? c.kind : 'updated') as 'updated'}`,
                    {
                      activity: (c.activityId && titleOf.get(c.activityId)) || t('anActivity'),
                    },
                  )}
                </span>
                {c.fields.length && c.kind === 'updated' ? (
                  <span className="text-sm text-text-muted">
                    {c.fields
                      .filter((f) =>
                        ['startAt', 'endAt', 'location', 'route', 'title', 'config'].includes(f),
                      )
                      .map((f) => t(`fields.${f as 'startAt'}`))
                      .join(', ')}
                  </span>
                ) : null}
                <span className="text-xs text-text-muted">
                  {[c.actorName, format.relativeTime(new Date(c.at), now)]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </Dialog>
      </div>
    </JourneyGlass>
  );
}

/** A small marker on a bubble: something to do, done, closing soon, or cancelled. */
export function PointBadge({ point }: { point: Point }) {
  const t = useTranslations('journey');
  if (point.badge === 'cancelled')
    return (
      <span className="grid size-7 place-items-center rounded-pill bg-danger text-on-danger shadow-card">
        <Ban aria-hidden className="size-4" />
      </span>
    );
  if (point.badge === 'done')
    return (
      <span className="grid size-7 place-items-center rounded-pill bg-success text-on-success shadow-card">
        <Check aria-hidden className="size-4" strokeWidth={3} />
      </span>
    );
  if (point.badge === 'deadline')
    return (
      <span className="grid size-7 place-items-center rounded-pill bg-danger text-on-danger shadow-card">
        <Clock aria-hidden className="size-4" />
      </span>
    );
  if (point.badge === 'action')
    return (
      <span
        aria-hidden
        className="relative flex size-5"
        title={t('state.action', { count: point.open.length })}
      >
        <span className="bg-cta absolute inline-flex size-full animate-ping rounded-pill opacity-60" />
        <span className="bg-cta relative inline-flex size-5 rounded-pill ring-2 ring-surface-raised" />
      </span>
    );
  return null;
}

/** Under the point in focus: "Now", "Next · in 2 days", "Ended". */
export function PhasePill({ point }: { point: Point }) {
  const t = useTranslations('journey');
  const format = useFormatter();
  const now = useNow({ updateInterval: 30_000 });
  if (point.activity.status === 'cancelled')
    return (
      <span className="rounded-pill bg-danger px-3 py-1 text-[0.8125rem] font-bold text-on-danger shadow-card">
        {t('cancelled')}
      </span>
    );
  if (point.skipped)
    return (
      <span className="glass rounded-pill px-3 py-1 text-[0.8125rem] font-semibold text-text-muted">
        {t('state.skipped')}
      </span>
    );
  if (point.phase === 'past')
    return (
      <span className="glass rounded-pill px-3 py-1 text-[0.8125rem] font-semibold text-text-muted">
        {t('ended')}
      </span>
    );
  return (
    <span className="bg-cta inline-flex items-center gap-1 rounded-pill px-3 py-1 text-[0.8125rem] font-extrabold text-on-cta">
      {point.phase === 'now' ? (
        <>
          <Check aria-hidden className="size-3.5" strokeWidth={3} />
          {t('nowShort')}
        </>
      ) : (
        format.relativeTime(new Date(point.activity.startAt), now)
      )}
    </span>
  );
}

/**
 * The focus card, after design/: the point's name, then the few facts that
 * matter to the member (their dish, their allergies, the time, the place),
 * and what still needs them, answered in a sheet without leaving the path.
 */
function FocusCard({ point, timeline }: { point: Point; timeline: Timeline }) {
  const t = useTranslations('journey');
  const locale = useLocale();
  const facts = useActivityFacts(point, timeline);
  const actionTitle = useActionTitle();
  const [sheetOpen, setSheetOpen] = useState(false);
  const { activity } = point;
  const href = `/trips/${timeline.trip.id}/activity/${activity.id}`;
  const firstOpen = point.open[0];
  const title = pickText(activity.title, locale);
  // Beside a question or a word about the step itself there is no room for small talk.
  const now = useNow({ updateInterval: 60_000 });
  const talk = !firstOpen && !activity.liveStatus && isTalkTime(point, now);

  return (
    <article className="card max-h-[12.5rem] overflow-hidden rounded-[1.5rem] bg-surface-raised/92 p-3.5 shadow-raised sm:max-h-[13.5rem] sm:p-4">
      <Link
        href={href}
        className="flex items-start gap-2 rounded-control"
        aria-label={`${title}, ${t('allDetails')}`}
      >
        <ModuleIcon
          type={activity.type}
          config={activity.config}
          className="mt-0.5 size-4 shrink-0 text-accent"
        />
        <h3 className="line-clamp-2 min-w-0 flex-1 text-[0.9375rem] font-extrabold leading-snug text-text sm:text-base">
          {title}
        </h3>
        <ChevronRight
          aria-hidden
          className="mt-0.5 size-4 shrink-0 text-text-muted rtl:-scale-x-100"
        />
      </Link>
      <div aria-hidden className="my-2.5 h-px bg-border" />
      <div className="flex flex-col gap-2.5">
        <LiveStatusChip status={activity.liveStatus} />
        {talk ? (
          <TalkLine point={point} timeline={timeline}>
            {(said) => <FactLines compact facts={facts} max={said ? 2 : 4} />}
          </TalkLine>
        ) : (
          <FactLines compact facts={facts} max={firstOpen ? 2 : 4} />
        )}
        {firstOpen ? (
          <Button size="md" className="w-full" onClick={() => setSheetOpen(true)}>
            {actionTitle(firstOpen, activity)}
          </Button>
        ) : null}
        {point.actions.length ? (
          // Stays mounted after the last answer, so the member sees it land.
          <Dialog
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            title={title}
            closeLabel={t('close')}
            size="lg"
          >
            <ActionPanel
              tripId={timeline.trip.id}
              point={point}
              profile={timeline.profile}
              timeZone={timeline.trip.timeZone}
              onDone={() => setSheetOpen(false)}
            />
          </Dialog>
        ) : null}
      </div>
    </article>
  );
}
