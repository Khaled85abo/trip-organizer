'use client';

import { HeartHandshake, Lightbulb, NotebookPen, Plus } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { calendarDays, facilityAt, pickText, utcToZonedDate } from '@trip-organizer/shared';
import { activityArt, activityTone, ModuleArt } from '@/components/art/ModuleArt';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { RowArt, RowCard } from '@/components/ui/RowCard';
import { RowMenu } from '@/components/ui/RowMenu';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { cx } from '@/lib/cx';
import { timelineKey, useTimeline, type TimelineActivity } from '@/lib/parse/timeline';
import { ActivityActions } from './ActivityActions';
import { ActivityEditor, draftFrom, newDraftFromKind, type Draft } from './ActivityEditor';
import { useNoteFor } from '@/components/earlier/StepNotes';
import { FlavourNews } from './FlavourBoard';
import { hintsFor } from './hints';
import { ImportLink } from './ImportLink';
import { StepGallery } from './StepGallery';
import { useStepTools } from './stepTools';
import { membersNeeding } from '@/components/facilities/FacilitiesEditor';
import { useFacilityNeeds } from '@/lib/parse/facilities';

/**
 * The list planner: the trip's days one under the other, each a list of its
 * steps in time order. Organizers can switch to the path planner
 * (PathPlanner) and back with `switcher`.
 */
export function TimelineBuilder({ tripId, switcher }: { tripId: string; switcher?: ReactNode }) {
  const t = useTranslations('plan');
  const tm = useTranslations('modules');
  const ts = useTranslations('steps');
  const locale = useLocale();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const format = useFormatter();
  const queryClient = useQueryClient();
  const { data, isPending } = useTimeline(tripId);
  const { data: needsSummary } = useFacilityNeeds(tripId, Boolean(data?.me.isOrganizer));
  const tf = useTranslations('facilities');
  const te = useTranslations('earlier');
  const noteFor = useNoteFor(tripId);
  const needed = useMemo(() => membersNeeding(needsSummary?.needs), [needsSummary]);

  // A new trip lands here with ?add=1: the gallery opens on its first day.
  const [picker, setPicker] = useState<{ date: string } | null>(() =>
    searchParams.get('add') ? { date: '' } : null,
  );
  useEffect(() => {
    if (searchParams.get('add')) router.replace(pathname);
  }, [searchParams, router, pathname]);
  const [editing, setEditing] = useState<Draft | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: timelineKey(tripId) });

  const days = useMemo(() => {
    if (!data) return [];
    const tz = data.trip.timeZone;
    const list = calendarDays(
      utcToZonedDate(new Date(data.trip.startDate), tz),
      utcToZonedDate(new Date(data.trip.endDate), tz),
    );
    const byDay = new Map(list.map((d) => [d, [] as TimelineActivity[]]));
    const outside: TimelineActivity[] = [];
    for (const a of data.activities) {
      const day = utcToZonedDate(new Date(a.startAt), tz);
      (byDay.get(day) ?? outside).push(a);
    }
    return [
      ...[...byDay].map(([date, items]) => ({ date, items })),
      ...(outside.length ? [{ date: 'outside', items: outside }] : []),
    ];
  }, [data]);
  const { menuItems, deleteDialog } = useStepTools({
    tripId,
    timeZone: data?.trip.timeZone ?? 'UTC',
    tripDays: days.filter((d) => d.date !== 'outside').map((d) => d.date),
    onChanged: refresh,
  });

  if (isPending) return <Skeleton className="h-64" />;
  // A failed refresh keeps what was loaded (offline, say): only nothing at all is an error.
  if (!data) return <EmptyState title={t('loadError')} />;
  if (!data.me.isOrganizer) return <EmptyState title={t('organizersOnly')} />;
  const { trip } = data;

  const time = (a: TimelineActivity) =>
    a.allDay
      ? t('allDay')
      : format.dateTime(new Date(a.startAt), { timeStyle: 'short', timeZone: trip.timeZone });

  const tripDays = days.filter((d) => d.date !== 'outside');
  // An archived trip keeps its plan to look back on; reopening it allows changes again.
  const archived = trip.status === 'archived';
  const pickerDate = picker?.date || tripDays[0]?.date || '';

  const dayLabel = (date: string) => {
    const n = tripDays.findIndex((d) => d.date === date);
    if (n < 0 || !date) return null;
    return `${t('day', { n: n + 1 })} · ${format.dateTime(new Date(`${date}T12:00:00Z`), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    })}`;
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      {switcher ? <div className="-mb-4 flex justify-end">{switcher}</div> : null}
      <PageHero
        art="calendar"
        title={t('heroTitle')}
        tagline={t('heroTagline')}
        actions={
          archived ? null : (
            <>
              <Button size="lg" onClick={() => setPicker({ date: days[0]?.date ?? '' })}>
                <Plus aria-hidden className="size-5" />
                {t('add')}
              </Button>
              <ImportLink tripId={trip.id} size="lg" />
            </>
          )
        }
      />
      {archived ? (
        <Notice tone="info">
          {t('archived')}{' '}
          <Link href={`/trips/${trip.id}/settings`} className="font-bold text-primary underline">
            {t('archivedReopen')}
          </Link>
        </Notice>
      ) : null}

      {days.map(({ date, items }, dayIndex) => (
        <section key={date} aria-labelledby={`day-${date}`} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2 px-1">
            <div>
              {date === 'outside' ? null : (
                <p className="text-xs font-extrabold uppercase tracking-wider text-primary">
                  {t('day', { n: dayIndex + 1 })}
                </p>
              )}
              <h3 id={`day-${date}`} className="text-2xl font-extrabold text-text">
                {date === 'outside'
                  ? t('outside')
                  : format.dateTime(new Date(`${date}T12:00:00Z`), {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      timeZone: 'UTC',
                    })}
              </h3>
            </div>
            {date !== 'outside' && !archived ? (
              <Button
                variant="secondary"
                onClick={() => setPicker({ date })}
                aria-label={`${t('addToDay')}: ${t('day', { n: dayIndex + 1 })}`}
              >
                <Plus aria-hidden className="size-4" />
                {t('addToDay')}
              </Button>
            ) : null}
          </div>
          {items.length === 0 ? (
            <button
              type="button"
              onClick={() => setPicker({ date })}
              className="flex min-h-20 items-center justify-center gap-2 rounded-card border-2 border-dashed border-border-strong/40 bg-surface-raised/40 px-4 text-sm font-semibold text-text-muted transition-colors hover:border-primary/50 hover:text-primary"
            >
              <Plus aria-hidden className="size-4" />
              {t('emptyDay')}
            </button>
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map((activity) => {
                const hints = hintsFor(activity, trip);
                const note = noteFor(activity);
                // Facilities members need that this step does not describe yet.
                const undescribed =
                  activity.status === 'cancelled'
                    ? []
                    : [...needed.keys()].filter((kind) => !facilityAt(activity.facilities, kind));
                const title = pickText(activity.title, locale);
                const cancelled = activity.status === 'cancelled';
                return (
                  <li key={activity.id}>
                    <RowCard
                      onClick={() => setEditing(draftFrom(activity, trip.timeZone))}
                      label={t('editActivity', { title })}
                      chevron={false}
                      leading={
                        <RowArt tone={activityTone(activity)} muted={cancelled}>
                          <ModuleArt kind={activityArt(activity)} live={!cancelled} />
                        </RowArt>
                      }
                      meta={
                        <span className="tabular-nums">
                          {time(activity)} · {tm(`${activity.type}.name`)}
                        </span>
                      }
                      title={
                        <span className={cx(cancelled && 'line-through decoration-2')}>
                          {title}
                        </span>
                      }
                      subtitle={activity.location?.name}
                      trailing={
                        <>
                          {cancelled ? (
                            <Badge tone="danger">{t('cancelled')}</Badge>
                          ) : activity.participation === 'opt_in' ? (
                            <span className="hidden sm:inline-flex">
                              <Badge tone="primary">{t('participation.opt_in')}</Badge>
                            </span>
                          ) : null}
                          <RowMenu
                            label={t('moreFor', { title })}
                            items={menuItems(activity, () =>
                              setEditing(draftFrom(activity, trip.timeZone)),
                            )}
                          />
                        </>
                      }
                    >
                      {hints.length ||
                      undescribed.length ||
                      note ||
                      (activity.participation === 'opt_in' && !cancelled) ? (
                        <ul className="flex flex-wrap gap-2 ps-[4.25rem] sm:ps-[4.5rem]">
                          {activity.participation === 'opt_in' && !cancelled ? (
                            <li className="sm:hidden">
                              <Badge tone="primary">{t('participation.opt_in')}</Badge>
                            </li>
                          ) : null}
                          {note ? (
                            <li className="inline-flex max-w-full items-center gap-1.5 rounded-pill bg-primary-soft px-3 py-1 text-xs font-bold text-on-primary-soft">
                              <NotebookPen aria-hidden className="size-3.5 shrink-0" />
                              <span dir="auto" className="truncate">
                                {te('noteChip', { text: note.text })}
                              </span>
                            </li>
                          ) : null}
                          {undescribed.length ? (
                            <li className="inline-flex items-center gap-1.5 rounded-pill bg-primary-soft px-3 py-1 text-xs font-bold text-on-primary-soft">
                              <HeartHandshake aria-hidden className="size-3.5" />
                              {t('hints.facilities', {
                                list: undescribed
                                  .slice(0, 2)
                                  .map((k) => tf(`kinds.${k}`))
                                  .join(', '),
                                more: Math.max(0, undescribed.length - 2),
                              })}
                            </li>
                          ) : null}
                          {hints.map((h) => (
                            <li
                              key={h}
                              className="inline-flex items-center gap-1.5 rounded-pill bg-[color-mix(in_srgb,var(--color-warning)_14%,var(--color-surface-raised))] px-3 py-1 text-xs font-bold text-text"
                            >
                              <Lightbulb aria-hidden className="size-3.5 text-warning" />
                              {t(`hints.${h as 'emptyMenu'}`)}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </RowCard>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}

      <section aria-labelledby="trip-questions" className="flex flex-col gap-3">
        <SectionHeading
          id="trip-questions"
          title={t('actions.tripTitle')}
          hint={t('actions.body')}
        />
        <div className="card p-4 sm:p-5">
          <ActivityActions
            tripId={trip.id}
            timeZone={trip.timeZone}
            actions={data.actions}
            defaultDate={days[0]?.date ?? ''}
            hideHeading
          />
        </div>
      </section>

      <StepGallery
        open={Boolean(picker)}
        onOpenChange={(open) => !open && setPicker(null)}
        trip={trip}
        day={pickerDate || null}
        dayLabel={picker ? dayLabel(pickerDate) : null}
        activities={data.activities}
        onPick={(kind) => {
          setEditing(newDraftFromKind(kind, pickerDate, ts(`kinds.${kind.id as 'zoo'}.name`)));
          setPicker(null);
        }}
        onReuse={(activity) => {
          setEditing({
            ...draftFrom(activity, trip.timeZone),
            activityId: undefined,
            cancelled: false,
            date: pickerDate || draftFrom(activity, trip.timeZone).date,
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
          timeZone={trip.timeZone}
          organizerActions={data.actions}
          facilityNeeds={needsSummary?.needs}
          onSaved={() => void refresh()}
        />
      ) : null}

      <FlavourNews activities={data.activities} />
      {deleteDialog}
    </div>
  );
}
