'use client';

import { Save } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  saveActivityInputSchema,
  type ModuleType,
  type Participation,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Switch, TextArea, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import type { TimelineActivity } from '@/lib/parse/timeline';
import { ModuleArt, moduleTone } from '@/components/art/ModuleArt';
import { RowArt } from '@/components/ui/RowCard';
import { cleanConfig, defaultConfig, ModuleEditor } from './editors/ModuleEditors';
import { compact, fromInstant, toInstant } from './helpers';
import { ActivityActions } from './ActivityActions';

export interface Draft {
  activityId?: string;
  type: ModuleType;
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  locationName: string;
  address: string;
  directionsNote: string;
  participation: Participation;
  capacity: string;
  deadlineDate: string;
  deadlineTime: string;
  cancelled: boolean;
  config: Record<string, unknown>;
}

export function newDraft(type: ModuleType, date: string, title: string): Draft {
  return {
    type,
    title,
    description: '',
    date,
    startTime: type === 'meal' ? '12:00' : '09:00',
    endTime: '',
    allDay: false,
    locationName: '',
    address: '',
    directionsNote: '',
    participation: 'everyone',
    capacity: '',
    deadlineDate: '',
    deadlineTime: '',
    cancelled: false,
    config: defaultConfig(type),
  };
}

export function draftFrom(activity: TimelineActivity, timeZone: string): Draft {
  const start = fromInstant(activity.startAt, timeZone);
  const end = fromInstant(activity.endAt, timeZone);
  const deadline = fromInstant(activity.choiceDeadline, timeZone);
  return {
    activityId: activity.id,
    type: activity.type,
    title: activity.title.default,
    description: activity.description?.default ?? '',
    date: start.date,
    startTime: start.time,
    endTime: end.time,
    allDay: activity.allDay,
    locationName: activity.location?.name ?? '',
    address: activity.location?.address ?? '',
    directionsNote: activity.location?.directionsNote ?? '',
    participation: activity.participation,
    capacity: activity.capacity ? String(activity.capacity) : '',
    deadlineDate: deadline.date,
    deadlineTime: deadline.time,
    cancelled: activity.status === 'cancelled',
    config: activity.config,
  };
}

/** The saveActivity input for a draft, with times converted from the trip's zone. */
export function inputFrom(draft: Draft, tripId: string, timeZone: string) {
  const start = toInstant(draft.date, draft.allDay ? '00:00' : draft.startTime, timeZone);
  const end =
    !draft.allDay && draft.endTime ? toInstant(draft.date, draft.endTime, timeZone) : undefined;
  return compact({
    tripId,
    activityId: draft.activityId,
    type: draft.type,
    title: { default: draft.title.trim() },
    description: draft.description.trim() ? { default: draft.description.trim() } : undefined,
    startAt: start,
    endAt: end,
    allDay: draft.allDay,
    location: draft.locationName.trim()
      ? compact({
          name: draft.locationName.trim(),
          address: draft.address.trim(),
          directionsNote: draft.directionsNote.trim(),
        })
      : undefined,
    participation: draft.participation,
    capacity: draft.capacity ? Number(draft.capacity) : undefined,
    choiceDeadline: toInstant(draft.deadlineDate, draft.deadlineTime, timeZone),
    status: draft.cancelled ? 'cancelled' : 'planned',
    config: cleanConfig(draft.type, draft.config),
  });
}

/** Modules whose members answer something, so a deadline makes sense. */
const asksSomething = (draft: Draft) =>
  draft.participation === 'opt_in' ||
  draft.type === 'meal' ||
  draft.type === 'ticketed' ||
  (draft.type === 'briefing' && Boolean(draft.config.requireAck));

export function ActivityEditor({
  open,
  onOpenChange,
  initial,
  tripId,
  timeZone,
  organizerActions,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: Draft;
  tripId: string;
  timeZone: string;
  organizerActions: React.ComponentProps<typeof ActivityActions>['actions'];
  onSaved: () => void;
}) {
  const t = useTranslations('plan');
  const tc = useTranslations('common');
  const tm = useTranslations('modules');
  const tr = useTranslations();
  const { sessionToken } = useParseSession();
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const save = async () => {
    const parsed = saveActivityInputSchema.safeParse(inputFrom(draft, tripId, timeZone));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = String(issue?.path[0] ?? '');
      const known: Record<string, string> = {
        title: t('errors.title'),
        startAt: t('errors.start'),
        endAt: t('errors.end'),
        choiceDeadline: t('errors.deadline'),
      };
      setError(known[field] ?? `${issue?.path.join(' › ')}: ${issue?.message}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await cloud('saveActivity', parsed.data, sessionToken);
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(errorDetail(err) ?? tr(errorKey(err) as 'errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      closeLabel={tc('close')}
      title={
        <span className="inline-flex items-center gap-3">
          <RowArt tone={moduleTone(draft.type, draft.config)} className="size-10">
            <ModuleArt type={draft.type} config={draft.config} />
          </RowArt>
          {draft.activityId
            ? t('editTitle', { module: tm(`${draft.type}.name`) })
            : t('newTitle', { module: tm(`${draft.type}.name`) })}
        </span>
      }
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {tc('cancel')}
          </Button>
          <Button onClick={save} disabled={busy}>
            <Save aria-hidden className="size-4" />
            {busy ? tc('saving') : tc('save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <section className="grid gap-4 sm:grid-cols-2">
          <Field label={t('fields.title')} className="sm:col-span-2">
            <TextInput
              value={draft.title}
              onChange={(e) => set({ title: e.target.value })}
              maxLength={200}
            />
          </Field>
          <Field label={t('fields.date')}>
            <TextInput
              type="date"
              value={draft.date}
              onChange={(e) => set({ date: e.target.value })}
            />
          </Field>
          <div className="flex items-end">
            <Switch
              label={t('fields.allDay')}
              checked={draft.allDay}
              onChange={(allDay) => set({ allDay })}
            />
          </div>
          {!draft.allDay ? (
            <>
              <Field label={t('fields.startTime')}>
                <TextInput
                  type="time"
                  value={draft.startTime}
                  onChange={(e) => set({ startTime: e.target.value })}
                />
              </Field>
              <Field label={t('fields.endTime')} optional optionalLabel={tc('optional')}>
                <TextInput
                  type="time"
                  value={draft.endTime}
                  onChange={(e) => set({ endTime: e.target.value })}
                />
              </Field>
            </>
          ) : null}
          <Field
            label={t('fields.description')}
            optional
            optionalLabel={tc('optional')}
            className="sm:col-span-2"
          >
            <TextArea
              value={draft.description}
              onChange={(e) => set({ description: e.target.value })}
            />
          </Field>
          <p className="text-sm text-text-muted sm:col-span-2">
            {t('timeZoneNote', { zone: timeZone.replaceAll('_', ' ') })}
          </p>
        </section>

        {draft.type !== 'briefing' ? (
          <section className="grid gap-4 sm:grid-cols-2">
            <h3 className="font-semibold sm:col-span-2">{t('fields.place')}</h3>
            <Field label={t('placeName')} optional optionalLabel={tc('optional')}>
              <TextInput
                value={draft.locationName}
                onChange={(e) => set({ locationName: e.target.value })}
              />
            </Field>
            <Field
              label={t('address')}
              hint={t('addressHint')}
              optional
              optionalLabel={tc('optional')}
            >
              <TextInput value={draft.address} onChange={(e) => set({ address: e.target.value })} />
            </Field>
            <Field
              label={t('fields.directionsNote')}
              optional
              optionalLabel={tc('optional')}
              className="sm:col-span-2"
            >
              <TextInput
                value={draft.directionsNote}
                onChange={(e) => set({ directionsNote: e.target.value })}
              />
            </Field>
          </section>
        ) : null}

        <section className="flex flex-col gap-4">
          <h3 className="font-semibold">{tm(`${draft.type}.name`)}</h3>
          <ModuleEditor
            type={draft.type}
            config={draft.config}
            onChange={(config) => set({ config })}
            ctx={{ timeZone, date: draft.date }}
          />
        </section>

        <section className="flex flex-col gap-4">
          <h3 className="font-semibold">{t('fields.participation')}</h3>
          <SegmentedControl
            label={t('fields.participation')}
            value={draft.participation}
            onChange={(participation) => set({ participation })}
            options={[
              { value: 'everyone', label: t('participation.everyone') },
              { value: 'opt_in', label: t('participation.opt_in') },
            ]}
            className="max-w-md"
          />
          <p className="text-sm text-text-muted">{t(`participation.${draft.participation}Hint`)}</p>
          {draft.participation === 'opt_in' ? (
            <Field label={t('fields.capacity')} optional optionalLabel={tc('optional')}>
              <TextInput
                type="number"
                min={1}
                value={draft.capacity}
                onChange={(e) => set({ capacity: e.target.value })}
                className="max-w-32"
              />
            </Field>
          ) : null}
          {asksSomething(draft) ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <p className="text-sm text-text-muted sm:col-span-2">{t('deadlineHint')}</p>
              <Field label={t('fields.deadlineDate')} optional optionalLabel={tc('optional')}>
                <TextInput
                  type="date"
                  value={draft.deadlineDate}
                  onChange={(e) => set({ deadlineDate: e.target.value })}
                />
              </Field>
              <Field label={t('fields.deadlineTime')} optional optionalLabel={tc('optional')}>
                <TextInput
                  type="time"
                  value={draft.deadlineTime}
                  onChange={(e) => set({ deadlineTime: e.target.value })}
                />
              </Field>
            </div>
          ) : null}
        </section>

        {draft.activityId ? (
          <>
            <ActivityActions
              tripId={tripId}
              activityId={draft.activityId}
              optIn={draft.participation === 'opt_in'}
              timeZone={timeZone}
              actions={organizerActions}
              defaultDate={draft.date}
            />
            <Switch
              label={t('fields.cancelled')}
              description={t('fields.cancelledHint')}
              checked={draft.cancelled}
              onChange={(cancelled) => set({ cancelled })}
            />
          </>
        ) : null}

        {error ? <Notice tone="danger">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
