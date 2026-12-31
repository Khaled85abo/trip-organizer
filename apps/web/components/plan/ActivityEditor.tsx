'use client';

import { Save } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  daysBetween,
  deadlineFromPreset,
  presetOfDeadline,
  saveActivityInputSchema,
  stepFacts,
  transportConfigSchema,
  travelNeedsChoice,
  type DeadlinePreset,
  type GeoPoint,
  type ModuleType,
  type Participation,
  type FacilityNeed,
  type StepArt,
  type StepKind,
} from '@trip-organizer/shared';
import { PlacePicker } from '@/components/map/PlacePicker';
import { ChoicesClose } from './ChoicesClose';
import { ConfirmChange } from './ConfirmChange';
import { EasyTextEditor } from '@/components/easyRead/EasyTextEditor';
import { EarlierNotes } from '@/components/earlier/StepNotes';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Switch, TextArea, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { addDays } from '@/lib/day/brief';
import { cleanWifi, wifiDraft, WifiEditor, type WifiDraft } from '@/components/wifi/WifiEditor';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import type { TimelineActivity } from '@/lib/parse/timeline';
import { activityArt, activityTone, ModuleArt } from '@/components/art/ModuleArt';
import { LookPicker } from './LookPicker';
import {
  cleanFacilities,
  FacilitiesEditor,
  type FacilitiesValue,
} from '@/components/facilities/FacilitiesEditor';
import { RowArt } from '@/components/ui/RowCard';
import { cleanConfig, defaultConfig, ModuleEditor } from './editors/ModuleEditors';
import { compact, fromInstant, toInstant } from './helpers';
import { ActivityActions } from './ActivityActions';

export interface Draft {
  activityId?: string;
  type: ModuleType;
  title: string;
  description: string;
  /** What the step says, in short sentences; empty for none. */
  easyText: string;
  date: string;
  startTime: string;
  endTime: string;
  /** Days between the start and the end, for a night train or a long crossing. */
  endDays: number;
  allDay: boolean;
  locationName: string;
  address: string;
  directionsNote: string;
  geo: GeoPoint | undefined;
  participation: Participation;
  capacity: string;
  /** When choices close: a preset relative to the start, a custom date and time, or never. */
  deadlinePreset: DeadlinePreset | 'custom' | 'none';
  deadlineDate: string;
  deadlineTime: string;
  cancelled: boolean;
  config: Record<string, unknown>;
  /** The look from the step gallery; null for the module's own art. */
  art: StepArt | null;
  facilities: FacilitiesValue | undefined;
  wifi: WifiDraft | null;
}

export function newDraft(type: ModuleType, date: string, title: string): Draft {
  return {
    type,
    title,
    description: '',
    easyText: '',
    date,
    startTime: type === 'meal' ? '12:00' : '09:00',
    endTime: '',
    endDays: 0,
    allDay: false,
    locationName: '',
    address: '',
    directionsNote: '',
    geo: undefined,
    participation: 'everyone',
    capacity: '',
    // Kitchens want numbers the day before; the organizer can change it.
    deadlinePreset: type === 'meal' ? 'eve' : 'none',
    deadlineDate: '',
    deadlineTime: '',
    cancelled: false,
    config: defaultConfig(type),
    art: null,
    facilities: undefined,
    wifi: null,
  };
}

/** A new step from the gallery: its module, look, suggested time and head-start config. */
export function newDraftFromKind(kind: StepKind, date: string, title: string): Draft {
  const draft = newDraft(kind.type, date, title);
  return {
    ...draft,
    art: kind.art,
    startTime: kind.startTime ?? draft.startTime,
    participation: kind.participation ?? draft.participation,
    config: { ...draft.config, ...kind.config },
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
    easyText: activity.easyText?.default ?? '',
    date: start.date,
    startTime: start.time,
    endTime: end.time,
    endDays: end.date ? daysBetween(start.date, end.date) : 0,
    allDay: activity.allDay,
    locationName: activity.location?.name ?? '',
    address: activity.location?.address ?? '',
    directionsNote: activity.location?.directionsNote ?? '',
    geo: activity.location?.geo,
    participation: activity.participation,
    capacity: activity.capacity ? String(activity.capacity) : '',
    deadlinePreset: activity.choiceDeadline
      ? (presetOfDeadline(new Date(activity.choiceDeadline), start, timeZone) ?? 'custom')
      : 'none',
    deadlineDate: deadline.date,
    deadlineTime: deadline.time,
    cancelled: activity.status === 'cancelled',
    config: activity.config,
    art: activity.art,
    facilities: activity.facilities ?? undefined,
    wifi: wifiDraft(activity.wifi),
  };
}

/** The day a step ends: an end before the start is the next morning. */
export function endDateOf(draft: Pick<Draft, 'date' | 'startTime' | 'endTime' | 'endDays'>) {
  const days = draft.endDays || (draft.endTime < draft.startTime ? 1 : 0);
  return draft.date && days ? addDays(draft.date, days) : draft.date;
}

/** The saveActivity input for a draft, with times converted from the trip's zone. */
export function inputFrom(draft: Draft, tripId: string, timeZone: string) {
  const start = toInstant(draft.date, draft.allDay ? '00:00' : draft.startTime, timeZone);
  const end =
    !draft.allDay && draft.endTime
      ? toInstant(endDateOf(draft), draft.endTime, timeZone)
      : undefined;
  return compact({
    tripId,
    activityId: draft.activityId,
    type: draft.type,
    title: { default: draft.title.trim() },
    description: draft.description.trim() ? { default: draft.description.trim() } : undefined,
    easyText: draft.easyText.trim() ? { default: draft.easyText.trim() } : undefined,
    startAt: start,
    endAt: end,
    allDay: draft.allDay,
    location: draft.locationName.trim()
      ? compact({
          name: draft.locationName.trim(),
          address: draft.address.trim(),
          directionsNote: draft.directionsNote.trim(),
          geo: draft.geo,
        })
      : undefined,
    participation: draft.participation,
    capacity: draft.capacity ? Number(draft.capacity) : undefined,
    choiceDeadline: deadlineOf(draft, timeZone),
    status: draft.cancelled ? 'cancelled' : 'planned',
    config: cleanConfig(draft.type, draft.config),
    art: draft.art ?? undefined,
    facilities: cleanFacilities(draft.facilities),
    wifi: cleanWifi(draft.wifi),
  });
}

/** The instant choices close, from the preset or the custom date and time. */
export function deadlineOf(draft: Draft, timeZone: string): string | undefined {
  if (draft.deadlinePreset === 'none') return undefined;
  if (draft.deadlinePreset === 'custom')
    return toInstant(draft.deadlineDate, draft.deadlineTime, timeZone);
  if (!draft.date || (!draft.allDay && !draft.startTime)) return undefined;
  return deadlineFromPreset(
    draft.deadlinePreset,
    { date: draft.date, time: draft.allDay ? '00:00' : draft.startTime },
    timeZone,
  ).toISOString();
}

/** Modules whose members answer something, so a deadline makes sense. */
const asksSomething = (draft: Draft) =>
  draft.participation === 'opt_in' ||
  draft.type === 'meal' ||
  draft.type === 'ticketed' ||
  (draft.type === 'transport' &&
    travelNeedsChoice(transportConfigSchema.parse({ mode: 'bus', ...draft.config }))) ||
  (draft.type === 'briefing' && Boolean(draft.config.requireAck));

export function ActivityEditor({
  open,
  onOpenChange,
  initial,
  tripId,
  timeZone,
  organizerActions,
  facilityNeeds,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: Draft;
  tripId: string;
  timeZone: string;
  organizerActions: React.ComponentProps<typeof ActivityActions>['actions'];
  /** How many members need each facility, to mark them in the facilities section. */
  facilityNeeds?: Partial<Record<FacilityNeed, number>>;
  /** With the saved step's id, new or not. */
  onSaved: (activityId: string) => void;
}) {
  const t = useTranslations('plan');
  const tc = useTranslations('common');
  const tm = useTranslations('modules');
  const tr = useTranslations();
  const format = useFormatter();
  const { sessionToken } = useParseSession();
  const [draft, setDraft] = useState(initial);
  const [askConfirm, setAskConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const save = async () => {
    const parsed = saveActivityInputSchema.safeParse({
      ...inputFrom(draft, tripId, timeZone),
      ...(askConfirm ? { askConfirm } : {}),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = String(issue?.path[0] ?? '');
      const known: Record<string, string> = {
        title: t('errors.title'),
        startAt: t('errors.start'),
        endAt: t('errors.end'),
        choiceDeadline: t('errors.deadline'),
        wifi: t('errors.wifi'),
      };
      setError(known[field] ?? `${issue?.path.join(' › ')}: ${issue?.message}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const saved = await cloud<{ activityId: string }>('saveActivity', parsed.data, sessionToken);
      onSaved(saved.activityId);
      onOpenChange(false);
    } catch (err) {
      setError(errorDetail(err) ?? tr(errorKey(err) as 'errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  // What members would read about the change, once the draft can be saved.
  const facts = (d: Draft) => {
    const input = saveActivityInputSchema.safeParse(inputFrom(d, tripId, timeZone));
    return input.success ? stepFacts(input.data) : null;
  };
  const was = draft.activityId ? facts(initial) : null;
  const now = draft.activityId ? facts(draft) : null;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      closeLabel={tc('close')}
      title={
        <span className="inline-flex items-center gap-3">
          <RowArt tone={activityTone(draft)} className="size-10">
            <ModuleArt kind={activityArt(draft)} live />
          </RowArt>
          {draft.activityId
            ? t('editTitle', { module: tm(`${draft.type}.name`) })
            : // The gallery's own word for it (“Stargazing”), not the module it is made of.
              t('newTitle', { module: initial.title.trim() || tm(`${draft.type}.name`) })}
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
                  onChange={(e) => set({ startTime: e.target.value, endDays: 0 })}
                />
              </Field>
              <Field
                label={t('fields.endTime')}
                hint={
                  draft.endTime && draft.date && endDateOf(draft) !== draft.date
                    ? t('fields.endsOn', {
                        date: format.dateTime(new Date(`${endDateOf(draft)}T12:00:00Z`), {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          timeZone: 'UTC',
                        }),
                      })
                    : undefined
                }
                optional
                optionalLabel={tc('optional')}
              >
                <TextInput
                  type="time"
                  value={draft.endTime}
                  onChange={(e) => set({ endTime: e.target.value, endDays: 0 })}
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
          <div className="sm:col-span-2">
            <EasyTextEditor value={draft.easyText} onChange={(easyText) => set({ easyText })} />
          </div>
          <p className="text-sm text-text-muted sm:col-span-2">
            {t('timeZoneNote', { zone: timeZone.replaceAll('_', ' ') })}
          </p>
        </section>

        <LookPicker
          type={draft.type}
          config={draft.config}
          value={draft.art}
          onChange={(art) => set({ art })}
        />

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
            <PlacePicker
              tripId={tripId}
              name={draft.locationName}
              geo={draft.geo}
              onChange={({ geo, name, address }) =>
                set({
                  geo,
                  ...(name && !draft.locationName.trim() ? { locationName: name } : {}),
                  ...(address && !draft.address.trim() ? { address } : {}),
                })
              }
            />
          </section>
        ) : null}
        <EarlierNotes
          tripId={tripId}
          activityId={draft.activityId}
          step={{
            type: draft.type,
            location: { name: draft.locationName, geo: draft.geo },
            config: draft.config,
          }}
        />

        <div className="card p-4 sm:p-5">
          <FacilitiesEditor
            value={draft.facilities}
            onChange={(facilities) => set({ facilities })}
            needs={facilityNeeds}
          />
        </div>

        <div className="card p-4 sm:p-5">
          <WifiEditor value={draft.wifi} onChange={(wifi) => set({ wifi })} />
        </div>

        <section className="flex flex-col gap-4">
          <h3 className="font-semibold">{tm(`${draft.type}.name`)}</h3>
          <ModuleEditor
            type={draft.type}
            config={draft.config}
            onChange={(config) => set({ config })}
            ctx={{ tripId, timeZone, date: draft.date }}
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
        </section>

        {asksSomething(draft) ? (
          <ChoicesClose
            draft={draft}
            deadline={deadlineOf(draft, timeZone)}
            timeZone={timeZone}
            onChange={set}
          />
        ) : null}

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

        {draft.activityId && was && now ? (
          <ConfirmChange
            tripId={tripId}
            activityId={draft.activityId}
            was={was}
            now={now}
            checked={askConfirm}
            onChange={setAskConfirm}
          />
        ) : null}

        {error ? <Notice tone="danger">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
