'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  Clock,
  HeartHandshake,
  Lightbulb,
  MapPin,
  MessageCircleQuestionMark,
  NotebookPen,
  Pencil,
  Plus,
} from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { calendarDays, facilityAt, pickText, utcToZonedDate } from '@trip-organizer/shared';
import { ModuleIcon } from '@/components/activity/ModuleIcon';
import { Bubble } from '@/components/art/Bubble';
import { activityArt, activityTone, ModuleArt } from '@/components/art/ModuleArt';
import { Sparks } from '@/components/art/Sparks';
import { membersNeeding } from '@/components/facilities/FacilitiesEditor';
import {
  DayPager,
  type DayPagerHandle,
  type PathDay,
  type PointLook,
} from '@/components/journey/DayPager';
import { PhasePill, PointBadge } from '@/components/journey/JourneyView';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { RowMenu } from '@/components/ui/RowMenu';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useFacilityNeeds } from '@/lib/parse/facilities';
import { timelineKey, useTimeline, type Timeline } from '@/lib/parse/timeline';
import { planDays, type PlanItem } from '@/lib/plan/days';
import { buildPoints, type Point } from '@/lib/trip/points';
import { ActivityActions } from './ActivityActions';
import { ActivityEditor, draftFrom, newDraftFromKind, type Draft } from './ActivityEditor';
import { useNoteFor } from '@/components/earlier/StepNotes';
import { FlavourNews } from './FlavourBoard';
import { hintsFor } from './hints';
import { ImportLink } from './ImportLink';
import { StepGallery } from './StepGallery';
import { useStepTools } from './stepTools';

/**
 * The path planner: the organizer plans on the very view members see (the
 * Journey's day pages and path, see DayPager). Each day's path ends with a
 * plus after its last step (an empty day has the plus alone), and the day
 * opens on it: a tap opens the step gallery for that day. Steps take their
 * place on the path by time, so a step that starts between two others lands
 * between them. A tap on the step in focus opens its editor; its card has
 * the step's time, place, hints and menu.
 */
type PlanDay = PathDay<PlanItem>;

export function PathPlanner({ tripId, switcher }: { tripId: string; switcher: ReactNode }) {
  const t = useTranslations('plan');
  const { data, isPending } = useTimeline(tripId);
  if (isPending) return <Skeleton className="h-[60dvh] rounded-card" />;
  // A failed refresh keeps what was loaded (offline, say): only nothing at all is an error.
  if (!data) return <EmptyState title={t('loadError')} />;
  if (!data.me.isOrganizer) return <EmptyState title={t('organizersOnly')} />;
  return <PathPlannerView timeline={data} switcher={switcher} />;
}

function PathPlannerView({ timeline, switcher }: { timeline: Timeline; switcher: ReactNode }) {
  const t = useTranslations('plan');
  const tj = useTranslations('journey');
  const ts = useTranslations('steps');
  const tf = useTranslations('facilities');
  const te = useTranslations('earlier');
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { trip } = timeline;
  const tz = trip.timeZone;
  // An archived trip keeps its plan to look back on; reopening it allows changes again.
  const archived = trip.status === 'archived';
  const { data: needsSummary } = useFacilityNeeds(trip.id, true);
  const needed = useMemo(() => membersNeeding(needsSummary?.needs), [needsSummary]);
  const noteFor = useNoteFor(trip.id);

  const firstDay = utcToZonedDate(new Date(trip.startDate), tz);
  const lastDay = utcToZonedDate(new Date(trip.endDate), tz);
  const points = useMemo(() => buildPoints(timeline, now), [timeline, now]);
  const days = useMemo(() => {
    const all = planDays(points, firstDay, lastDay, !archived);
    return archived ? all.filter((d) => d.items.length) : all;
  }, [points, firstDay, lastDay, archived]);
  const tripDays = useMemo(() => calendarDays(firstDay, lastDay), [firstDay, lastDay]);

  const [currentDay, setCurrentDay] = useState(() => {
    // An ongoing trip opens on today; one still to come on its first day.
    const today = utcToZonedDate(now, tz);
    return (days.find((d) => d.day >= today) ?? days[0])?.day ?? firstDay;
  });
  const [chosen, setChosen] = useState<Record<string, string>>({});
  // A new trip lands here with ?add=1: the gallery opens on its first day.
  const [picker, setPicker] = useState<{ date: string } | null>(() =>
    searchParams.get('add') && !archived ? { date: firstDay } : null,
  );
  useEffect(() => {
    if (searchParams.get('add')) router.replace(pathname);
  }, [searchParams, router, pathname]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const pager = useRef<DayPagerHandle>(null);
  /** A step just saved: the path glides to it once the plan has reloaded. */
  const arriving = useRef<string | null>(null);
  /** A step just added lands with a burst, once. */
  const [landing, setLanding] = useState<string | null>(null);
  useEffect(() => {
    if (!landing) return;
    const timer = setTimeout(() => setLanding(null), 4_000);
    return () => clearTimeout(timer);
  }, [landing]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: timelineKey(trip.id) });
  const showStep = async (activityId?: string) => {
    arriving.current = activityId ?? null;
    await refresh();
  };
  const { menuItems, deleteDialog } = useStepTools({
    tripId: trip.id,
    timeZone: tz,
    tripDays,
    onChanged: showStep,
  });

  useEffect(() => {
    const id = arriving.current;
    if (!id || !days.some((d) => d.items.some((item) => item.id === id))) return;
    arriving.current = null;
    pager.current?.goToPoint(id, true);
  }, [days]);

  const focusOf = (d: PlanDay) => {
    const id = chosen[d.day];
    if (id && d.items.some((item) => item.id === id)) return id;
    // A day opens on its plus, where the next step goes; an archived one at its start.
    return (d.items.find((item) => item.kind === 'add') ?? d.items[0])?.id ?? '';
  };
  const found = days.findIndex((d) => d.day >= currentDay);
  const index = found >= 0 ? found : days.length - 1;

  const longDate = (day: string) =>
    format.dateTime(new Date(`${day}T12:00:00Z`), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });
  const dayName = (d: PlanDay) => (d.n === null ? t('outside') : t('day', { n: d.n }));
  const pickerDay = days.find((d) => d.day === picker?.date);
  const edit = (point: Point) => setEditing(draftFrom(point.activity, tz));

  const renderPoint = (item: PlanItem, { focused, near }: { focused: boolean; near: boolean }) => {
    if (item.kind === 'add') {
      const d = days.find((x) => x.day === item.day)!;
      const label = t('path.addTo', { day: `${dayName(d)}, ${longDate(d.day)}` });
      const look: PointLook = {
        label,
        bubble: (
          <Bubble tone="sunset" active={focused} className="size-[5.75rem] sm:size-[6.5rem]">
            <ModuleArt kind="plus" live={focused} />
          </Bubble>
        ),
        caption: (
          <span className="glass flex items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-sm font-bold text-text">
            <Plus aria-hidden className="size-4 text-accent" strokeWidth={2.5} />
            {t('add')}
          </span>
        ),
        focusCaption: (
          <span className="bg-cta inline-flex items-center gap-1 rounded-pill px-3 py-1 text-[0.8125rem] font-extrabold text-on-cta">
            <Plus aria-hidden className="size-3.5" strokeWidth={3} />
            {t('add')}
          </span>
        ),
        card: near ? (
          <AddCard
            eyebrow={dayName(d)}
            date={longDate(d.day)}
            count={d.items.length - 1}
            onAdd={() => setPicker({ date: d.day })}
          />
        ) : null,
      };
      return look;
    }

    const { point } = item;
    const { activity } = point;
    const title = pickText(activity.title, locale);
    const cancelled = activity.status === 'cancelled';
    const hints = hintsFor(activity, trip);
    const remembered = noteFor(activity);
    // Facilities members need that this step does not describe yet.
    const undescribed = cancelled
      ? []
      : [...needed.keys()].filter((kind) => !facilityAt(activity.facilities, kind));
    const time = activity.allDay
      ? tj('allDayShort')
      : format.dateTime(new Date(activity.startAt), {
          hour: 'numeric',
          minute: '2-digit',
          timeZone: tz,
        });
    const look: PointLook = {
      label: [
        t('editActivity', { title }),
        activity.allDay
          ? tj('allDay')
          : format.dateTime(new Date(activity.startAt), {
              weekday: 'long',
              hour: 'numeric',
              minute: '2-digit',
              timeZone: tz,
            }),
        cancelled ? t('cancelled') : '',
      ]
        .filter(Boolean)
        .join(', '),
      phase: point.phase,
      bubble: (
        <Bubble
          tone={activityTone(activity)}
          active={focused && !cancelled}
          muted={cancelled && !focused}
          className={cx(
            'size-[5.75rem] sm:size-[6.5rem]',
            landing === activity.id && focused && 'just-landed',
          )}
        >
          <ModuleArt kind={activityArt(activity)} live={focused && !cancelled} />
          {landing === activity.id && focused && !cancelled ? <Sparks /> : null}
        </Bubble>
      ),
      badge: cancelled ? (
        <PointBadge point={point} />
      ) : hints.length || undescribed.length ? (
        <span
          title={t('path.hintsWaiting')}
          className="grid size-7 place-items-center rounded-pill bg-surface-raised text-warning shadow-card ring-2 ring-[color-mix(in_srgb,var(--color-warning)_45%,transparent)]"
        >
          <Lightbulb aria-hidden className="size-4" />
        </span>
      ) : null,
      caption: (
        <span className="glass flex max-w-[min(18rem,80vw)] items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-sm">
          <span className="shrink-0 tabular-nums text-text-muted">{time}</span>
          <span aria-hidden className="text-text-muted">
            ·
          </span>
          <span
            className={cx('truncate font-bold text-text', cancelled && 'line-through decoration-2')}
          >
            {title}
          </span>
        </span>
      ),
      focusCaption: <PhasePill point={point} />,
      card: near ? (
        <StepCard
          point={point}
          title={title}
          timeZone={tz}
          notes={[
            ...(remembered ? [te('noteChip', { text: remembered.text })] : []),
            ...hints.map((h) => t(`hints.${h}`)),
            ...(undescribed.length
              ? [
                  t('hints.facilities', {
                    list: undescribed
                      .slice(0, 2)
                      .map((k) => tf(`kinds.${k}`))
                      .join(', '),
                    more: Math.max(0, undescribed.length - 2),
                  }),
                ]
              : []),
          ]}
          first={
            remembered
              ? 'remembered'
              : undescribed.length > 0 && !hints.length
                ? 'facilities'
                : 'hint'
          }
          onEdit={() => edit(point)}
          menu={
            archived ? null : (
              <RowMenu
                label={t('moreFor', { title })}
                items={menuItems(activity, () => edit(point))}
              />
            )
          }
        />
      ) : null,
    };
    return look;
  };

  return (
    <div className="-mb-36 flex flex-col gap-3">
      <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        <div className="glass flex shrink-0 rounded-pill">{switcher}</div>
        <Button variant="secondary" className="shrink-0" onClick={() => setQuestionsOpen(true)}>
          <MessageCircleQuestionMark aria-hidden className="size-4" />
          {t('path.tripQuestions')}
        </Button>
        {archived ? null : <ImportLink tripId={trip.id} />}
      </div>
      {archived ? (
        <p className="glass rounded-card px-4 py-3 text-sm text-text">
          {t('archived')}{' '}
          <Link href={`/trips/${trip.id}/settings`} className="font-bold text-primary underline">
            {t('archivedReopen')}
          </Link>
        </p>
      ) : null}

      {days.length ? (
        <DayPager
          ref={pager}
          days={days}
          index={index}
          focusOf={focusOf}
          getId={(item) => item.id}
          renderPoint={renderPoint}
          onActivate={(item) =>
            item.kind === 'add' ? setPicker({ date: item.day }) : edit(item.point)
          }
          onDayChange={setCurrentDay}
          onFocusChange={(day, id) => setChosen((c) => (c[day] === id ? c : { ...c, [day]: id }))}
          listLabel={t('path.label')}
        />
      ) : (
        <EmptyState illustration={<ModuleArt kind="binoculars" live />} title={t('path.nothing')} />
      )}

      <StepGallery
        open={Boolean(picker)}
        onOpenChange={(open) => !open && setPicker(null)}
        trip={trip}
        day={picker?.date ?? null}
        dayLabel={pickerDay ? `${dayName(pickerDay)} · ${longDate(pickerDay.day)}` : null}
        activities={timeline.activities}
        onPick={(kind) => {
          if (!picker) return;
          setEditing(newDraftFromKind(kind, picker.date, ts(`kinds.${kind.id as 'zoo'}.name`)));
          setPicker(null);
        }}
        onReuse={(activity) => {
          if (!picker) return;
          setEditing({
            ...draftFrom(activity, tz),
            activityId: undefined,
            cancelled: false,
            date: picker.date,
          });
          setPicker(null);
        }}
      />

      {editing ? (
        <ActivityEditor
          key={editing.activityId ?? `new-${editing.type}-${editing.date}`}
          open
          onOpenChange={(open) => !open && setEditing(null)}
          initial={editing}
          tripId={trip.id}
          timeZone={tz}
          organizerActions={timeline.actions}
          facilityNeeds={needsSummary?.needs}
          onSaved={(id) => {
            if (!editing.activityId) setLanding(id ?? null);
            void showStep(id);
          }}
        />
      ) : null}

      <Dialog
        open={questionsOpen}
        onOpenChange={setQuestionsOpen}
        title={t('actions.tripTitle')}
        description={t('actions.body')}
        closeLabel={tj('close')}
        size="lg"
      >
        <ActivityActions
          tripId={trip.id}
          timeZone={tz}
          actions={timeline.actions}
          defaultDate={firstDay}
          hideHeading
        />
      </Dialog>

      <FlavourNews activities={timeline.activities} />
      {deleteDialog}
    </div>
  );
}

/** Beside the plus in focus: the day, what it holds, and the way into the gallery. */
function AddCard({
  eyebrow,
  date,
  count,
  onAdd,
}: {
  eyebrow: string;
  date: string;
  count: number;
  onAdd: () => void;
}) {
  const t = useTranslations('plan');
  return (
    <article className="card flex flex-col gap-1 rounded-[1.5rem] bg-surface-raised/92 p-3.5 shadow-raised sm:p-4">
      <p className="text-xs font-extrabold uppercase tracking-wider text-primary">{eyebrow}</p>
      <h3 className="text-[0.9375rem] font-extrabold leading-snug text-text sm:text-base">
        {date}
      </h3>
      <p className="text-sm text-text-muted">{t('path.planned', { count })}</p>
      <Button size="md" className="mt-2 w-full" onClick={onAdd}>
        <Plus aria-hidden className="size-4" strokeWidth={2.5} />
        {t('add')}
      </Button>
    </article>
  );
}

/**
 * Beside the step in focus: what the organizer checks at a glance (when,
 * where, what is still missing), the step's menu, and its editor one tap away.
 */
function StepCard({
  point,
  title,
  timeZone,
  notes,
  first,
  onEdit,
  menu,
}: {
  point: Point;
  title: string;
  timeZone: string;
  /** What was remembered about the place, then gentle hints: what the step still misses. */
  notes: string[];
  /** What the first note is about: each has its icon. */
  first: 'remembered' | 'facilities' | 'hint';
  onEdit: () => void;
  menu: ReactNode;
}) {
  const t = useTranslations('plan');
  const tc = useTranslations('common');
  const tm = useTranslations('modules');
  const format = useFormatter();
  const { activity } = point;
  const when = activity.allDay
    ? t('allDay')
    : activity.endAt
      ? format.dateTimeRange(new Date(activity.startAt), new Date(activity.endAt), {
          hour: 'numeric',
          minute: '2-digit',
          timeZone,
        })
      : format.dateTime(new Date(activity.startAt), {
          hour: 'numeric',
          minute: '2-digit',
          timeZone,
        });
  const place = activity.location?.name;
  const note = notes[0];

  return (
    <article className="card max-h-[12.5rem] overflow-hidden rounded-[1.5rem] bg-surface-raised/92 p-3.5 shadow-raised sm:max-h-[13.5rem] sm:p-4">
      <div className="-me-2 -mt-2 flex items-start gap-2">
        <button
          type="button"
          onClick={onEdit}
          className="flex min-w-0 flex-1 items-start gap-2 rounded-control pt-2 text-start"
        >
          <ModuleIcon
            type={activity.type}
            config={activity.config}
            className="mt-0.5 size-4 shrink-0 text-accent"
          />
          <h3 className="line-clamp-2 min-w-0 flex-1 text-[0.9375rem] font-extrabold leading-snug text-text sm:text-base">
            {title}
          </h3>
        </button>
        {menu}
      </div>
      <div aria-hidden className="my-2 h-px bg-border" />
      <ul className="flex flex-col gap-1 text-sm text-text">
        <li className="flex items-center gap-2">
          <Clock aria-hidden className="size-4 shrink-0 text-text-muted" />
          <span className="truncate tabular-nums">
            {when} · {tm(`${activity.type}.name`)}
          </span>
        </li>
        {place ? (
          <li className="flex items-center gap-2">
            <MapPin aria-hidden className="size-4 shrink-0 text-text-muted" />
            <span className="truncate">{place}</span>
          </li>
        ) : null}
        {note ? (
          <li className="flex items-center gap-2 font-semibold">
            {first === 'remembered' ? (
              <NotebookPen aria-hidden className="size-4 shrink-0 text-primary" />
            ) : first === 'facilities' ? (
              <HeartHandshake aria-hidden className="size-4 shrink-0 text-primary" />
            ) : (
              <Lightbulb aria-hidden className="size-4 shrink-0 text-warning" />
            )}
            <span className="truncate">
              {note}
              {notes.length > 1 ? ` +${notes.length - 1}` : ''}
            </span>
          </li>
        ) : null}
      </ul>
      <Button variant="secondary" size="md" className="mt-2.5 w-full" onClick={onEdit}>
        <Pencil aria-hidden className="size-4" />
        {tc('edit')}
      </Button>
    </article>
  );
}
