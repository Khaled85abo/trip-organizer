'use client';

import { CalendarPlus, Copy, HeartHandshake, Lightbulb, Pencil, Plus, Trash2 } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  calendarDays,
  facilityAt,
  mealConfigSchema,
  transportConfigSchema,
  travelNeedsChoice,
  mealNeedsChoice,
  pickText,
  utcToZonedDate,
} from '@trip-organizer/shared';
import { activityArt, activityTone, ModuleArt } from '@/components/art/ModuleArt';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { RowArt, RowCard } from '@/components/ui/RowCard';
import { RowMenu } from '@/components/ui/RowMenu';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { cx } from '@/lib/cx';
import { cloud } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import {
  timelineKey,
  useTimeline,
  type Timeline,
  type TimelineActivity,
} from '@/lib/parse/timeline';
import { ActivityActions } from './ActivityActions';
import {
  ActivityEditor,
  draftFrom,
  inputFrom,
  newDraftFromKind,
  type Draft,
} from './ActivityEditor';
import { StepGallery } from './StepGallery';
import { membersNeeding } from '@/components/facilities/FacilitiesEditor';
import { useFacilityNeeds } from '@/lib/parse/facilities';

/** Validation hints (docs/04-features.md#timeline-builder-p2): gentle, never blocking. */
function hintsFor(activity: TimelineActivity, trip: Timeline['trip']): string[] {
  const hints: string[] = [];
  if (activity.type === 'meal') {
    const config = mealConfigSchema.safeParse(activity.config);
    if (config.success) {
      if (config.data.menuMode === 'choose' && !config.data.courses.some((c) => c.dishes.length))
        hints.push('emptyMenu');
      if (mealNeedsChoice(config.data) && !activity.choiceDeadline) hints.push('noDeadline');
    }
  }
  if (activity.participation === 'opt_in' && !activity.choiceDeadline) hints.push('noDeadline');
  if (activity.type === 'transport') {
    const config = transportConfigSchema.safeParse(activity.config);
    if (config.success && travelNeedsChoice(config.data) && !activity.choiceDeadline)
      hints.push('noDeadline');
  }
  if (
    activity.type === 'transport' &&
    !(activity.config as { from?: unknown }).from &&
    !activity.location
  )
    hints.push('noDeparture');
  const day = utcToZonedDate(new Date(activity.startAt), trip.timeZone);
  const first = utcToZonedDate(new Date(trip.startDate), trip.timeZone);
  const last = utcToZonedDate(new Date(trip.endDate), trip.timeZone);
  if (day < first || day > last) hints.push('outsideTrip');
  return [...new Set(hints)];
}

export function TimelineBuilder({ tripId }: { tripId: string }) {
  const t = useTranslations('plan');
  const tc = useTranslations('common');
  const tm = useTranslations('modules');
  const ts = useTranslations('steps');
  const locale = useLocale();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const format = useFormatter();
  const queryClient = useQueryClient();
  const { sessionToken } = useParseSession();
  const { data, isPending, error } = useTimeline(tripId);
  const { data: needsSummary } = useFacilityNeeds(tripId, Boolean(data?.me.isOrganizer));
  const tf = useTranslations('facilities');
  const needed = useMemo(() => membersNeeding(needsSummary?.needs), [needsSummary]);

  // A new trip lands here with ?add=1: the gallery opens on its first day.
  const [picker, setPicker] = useState<{ date: string } | null>(() =>
    searchParams.get('add') ? { date: '' } : null,
  );
  useEffect(() => {
    if (searchParams.get('add')) router.replace(pathname);
  }, [searchParams, router, pathname]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<TimelineActivity | null>(null);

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

  if (isPending) return <Skeleton className="h-64" />;
  if (error || !data) return <EmptyState title={t('loadError')} />;
  if (!data.me.isOrganizer) return <EmptyState title={t('organizersOnly')} />;
  const { trip } = data;

  const duplicate = async (activity: TimelineActivity, date?: string) => {
    const draft = draftFrom(activity, trip.timeZone);
    const input = inputFrom(
      { ...draft, activityId: undefined, date: date ?? draft.date },
      trip.id,
      trip.timeZone,
    );
    await cloud('saveActivity', input, sessionToken);
    await refresh();
  };

  const remove = async () => {
    if (!deleting) return;
    await cloud('deleteActivity', { activityId: deleting.id }, sessionToken);
    setDeleting(null);
    await refresh();
  };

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
      <PageHero
        art="calendar"
        title={t('heroTitle')}
        tagline={t('heroTagline')}
        actions={
          archived ? null : (
            <Button size="lg" onClick={() => setPicker({ date: days[0]?.date ?? '' })}>
              <Plus aria-hidden className="size-5" />
              {t('add')}
            </Button>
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
                            items={[
                              {
                                key: 'edit',
                                label: tc('edit'),
                                icon: <Pencil className="size-4" />,
                                onSelect: () => setEditing(draftFrom(activity, trip.timeZone)),
                              },
                              {
                                key: 'duplicate',
                                label: t('duplicate'),
                                icon: <Copy className="size-4" />,
                                onSelect: () => void duplicate(activity),
                              },
                              ...(tripDays.length > 1
                                ? tripDays.map((d, i) => ({
                                    key: `copy-${d.date}`,
                                    label: t('copyToDay', { n: i + 1 }),
                                    icon: <CalendarPlus className="size-4" />,
                                    onSelect: () => void duplicate(activity, d.date),
                                  }))
                                : []),
                              {
                                key: 'delete',
                                label: tc('delete'),
                                icon: <Trash2 className="size-4" />,
                                tone: 'danger' as const,
                                onSelect: () => setDeleting(activity),
                              },
                            ]}
                          />
                        </>
                      }
                    >
                      {hints.length ||
                      undescribed.length ||
                      (activity.participation === 'opt_in' && !cancelled) ? (
                        <ul className="flex flex-wrap gap-2 ps-[4.25rem] sm:ps-[4.5rem]">
                          {activity.participation === 'opt_in' && !cancelled ? (
                            <li className="sm:hidden">
                              <Badge tone="primary">{t('participation.opt_in')}</Badge>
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
        dayLabel={picker ? dayLabel(pickerDate) : null}
        activities={data.activities}
        timeZone={trip.timeZone}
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

      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t('deleteTitle')}
        description={
          deleting ? t('deleteBody', { title: pickText(deleting.title, locale) }) : undefined
        }
        closeLabel={tc('close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              {tc('cancel')}
            </Button>
            <Button variant="danger" onClick={() => void remove()}>
              <Trash2 aria-hidden className="size-4" />
              {tc('delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-muted">{t('deleteHint')}</p>
      </Dialog>
    </div>
  );
}
