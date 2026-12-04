'use client';

import { CalendarPlus, Copy, Lightbulb, Pencil, Plus, Trash2 } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  calendarDays,
  mealConfigSchema,
  mealNeedsChoice,
  moduleTypes,
  pickText,
  utcToZonedDate,
  type ModuleType,
} from '@trip-organizer/shared';
import { ModuleIcon } from '@/components/activity/ModuleIcon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { cloud } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import {
  timelineKey,
  useTimeline,
  type Timeline,
  type TimelineActivity,
} from '@/lib/parse/timeline';
import { ActivityActions } from './ActivityActions';
import { ActivityEditor, draftFrom, inputFrom, newDraft, type Draft } from './ActivityEditor';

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
  const locale = useLocale();
  const format = useFormatter();
  const queryClient = useQueryClient();
  const { sessionToken } = useParseSession();
  const { data, isPending, error } = useTimeline(tripId);

  const [picker, setPicker] = useState<{ date: string } | null>(null);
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

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-text-muted">{t('intro')}</p>
        <Button onClick={() => setPicker({ date: days[0]?.date ?? '' })}>
          <Plus aria-hidden className="size-4" />
          {t('add')}
        </Button>
      </div>

      {days.map(({ date, items }, dayIndex) => (
        <section key={date} aria-labelledby={`day-${date}`} className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id={`day-${date}`} className="font-display text-2xl">
              {date === 'outside'
                ? t('outside')
                : `${t('day', { n: dayIndex + 1 })} · ${format.dateTime(new Date(`${date}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}`}
            </h2>
            {date !== 'outside' ? (
              <Button variant="ghost" onClick={() => setPicker({ date })}>
                <CalendarPlus aria-hidden className="size-4" />
                {t('addToDay')}
              </Button>
            ) : null}
          </div>
          {items.length === 0 ? (
            <p className="rounded-card border border-dashed border-border-strong px-4 py-6 text-center text-sm text-text-muted">
              {t('emptyDay')}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {items.map((activity) => {
                const hints = hintsFor(activity, trip);
                return (
                  <li key={activity.id} className="card flex flex-col gap-3 p-4">
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-pill bg-primary-soft text-on-primary-soft">
                        <ModuleIcon
                          type={activity.type}
                          config={activity.config}
                          className="size-5"
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold tabular-nums text-text-muted">
                          {time(activity)} · {tm(`${activity.type}.name`)}
                        </p>
                        <p className="font-semibold">{pickText(activity.title, locale)}</p>
                        {activity.location?.name ? (
                          <p className="text-sm text-text-muted">{activity.location.name}</p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {activity.status === 'cancelled' ? (
                          <Badge tone="danger">{t('cancelled')}</Badge>
                        ) : null}
                        {activity.participation === 'opt_in' ? (
                          <Badge>{t('participation.opt_in')}</Badge>
                        ) : null}
                      </div>
                    </div>
                    {hints.length ? (
                      <ul className="flex flex-wrap gap-2">
                        {hints.map((h) => (
                          <li
                            key={h}
                            className="inline-flex items-center gap-1.5 rounded-pill bg-warning px-3 py-1 text-xs font-medium text-on-warning"
                          >
                            <Lightbulb aria-hidden className="size-3.5" />
                            {t(`hints.${h as 'emptyMenu'}`)}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-1 border-t border-border/70 pt-2">
                      <Button
                        variant="ghost"
                        onClick={() => setEditing(draftFrom(activity, trip.timeZone))}
                        aria-label={t('editActivity', { title: pickText(activity.title, locale) })}
                      >
                        <Pencil aria-hidden className="size-4" />
                        {tc('edit')}
                      </Button>
                      <IconButton
                        label={t('duplicate')}
                        icon={<Copy className="size-4" />}
                        onClick={() => void duplicate(activity)}
                      />
                      {days.length > 1 ? (
                        <Select
                          aria-label={t('copyTo')}
                          className="min-h-11 w-auto max-w-40 text-sm"
                          value=""
                          onChange={(e) =>
                            e.target.value && void duplicate(activity, e.target.value)
                          }
                        >
                          <option value="">{t('copyTo')}…</option>
                          {days
                            .filter((d) => d.date !== 'outside')
                            .map((d, i) => (
                              <option key={d.date} value={d.date}>
                                {t('day', { n: i + 1 })}
                              </option>
                            ))}
                        </Select>
                      ) : null}
                      <IconButton
                        className="ms-auto"
                        label={tc('remove')}
                        icon={<Trash2 className="size-4" />}
                        onClick={() => setDeleting(activity)}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}

      <div className="card p-5">
        <ActivityActions
          tripId={trip.id}
          timeZone={trip.timeZone}
          actions={data.actions}
          defaultDate={days[0]?.date ?? ''}
        />
      </div>

      <Dialog
        open={Boolean(picker)}
        onOpenChange={(open) => !open && setPicker(null)}
        title={t('pickModule')}
        description={t('pickModuleBody')}
        closeLabel={tc('close')}
        size="lg"
      >
        <ul className="grid gap-3 sm:grid-cols-2">
          {moduleTypes.map((type) => (
            <li key={type}>
              <button
                type="button"
                onClick={() => {
                  setEditing(
                    newDraft(type as ModuleType, picker?.date ?? '', tm(`${type}.defaultTitle`)),
                  );
                  setPicker(null);
                }}
                className="flex w-full items-start gap-3 rounded-card border border-border p-4 text-start hover:border-primary hover:bg-primary-soft/40"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-pill bg-primary-soft text-on-primary-soft">
                  <ModuleIcon type={type} className="size-5" />
                </span>
                <span>
                  <span className="block font-semibold">{tm(`${type}.name`)}</span>
                  <span className="block text-sm text-text-muted">{tm(`${type}.description`)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Dialog>

      {editing ? (
        <ActivityEditor
          key={editing.activityId ?? `new-${editing.type}-${editing.date}`}
          open
          onOpenChange={(open) => !open && setEditing(null)}
          initial={editing}
          tripId={trip.id}
          timeZone={trip.timeZone}
          organizerActions={data.actions}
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
