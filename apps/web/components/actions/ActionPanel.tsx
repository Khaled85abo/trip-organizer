'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, Lock } from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  deadlineUrgency,
  pickText,
  ticketedConfigSchema,
  type AnswerField,
  type ChangeAsk,
  type ProfileSnapshot,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Checkbox, Field, Select, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { cx } from '@/lib/cx';
import { OutboxNote } from '@/components/pwa/OutboxNote';
import { useSendOrQueue } from '@/lib/offline/outbox';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import {
  timelineKey,
  type MyResponse,
  type TimelineAction,
  type TimelineActivity,
} from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';
import { ChangeFacts } from './ChangeFacts';
import { DishPicker } from './DishPicker';
import { SlideToConfirm } from './SlideToConfirm';
import { TravelPicker } from './TravelPicker';
import { Stamp } from './Stamp';

/** Calls a Cloud function for an action and refreshes the timeline; errors become messages. */
function useActionCall(tripId: string) {
  const queryClient = useQueryClient();
  const tr = useTranslations();
  const sendOrQueue = useSendOrQueue();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Without signal the answer waits in the outbox (docs/plans/offline.md, step 6) and goes
  // out once the server answers; the row says *Waiting to send* meanwhile.
  const run = async (name: 'completeAction' | 'saveChoice', params: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const outcome = await sendOrQueue(name, params, tripId);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(20);
      if (outcome === 'sent')
        await queryClient.invalidateQueries({ queryKey: timelineKey(tripId) });
      return true;
    } catch (err) {
      setError(tr(errorKey(err) as 'errors.GENERIC'));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const refresh = () => queryClient.invalidateQueries({ queryKey: timelineKey(tripId) });
  return { run, busy, error, refresh };
}

function Deadline({ action, timeZone }: { action: TimelineAction; timeZone: string }) {
  const t = useTranslations('actions');
  const format = useFormatter();
  if (action.closedAt) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-text-muted">
        <Lock aria-hidden className="size-3.5" />
        {t('closed')}
      </p>
    );
  }
  if (!action.deadline) return null;
  const urgency = deadlineUrgency(action.deadline);
  return (
    <p
      className={cx(
        'flex items-center gap-1.5 text-xs',
        urgency === 'urgent' || urgency === 'overdue'
          ? 'font-semibold text-danger'
          : urgency === 'soon'
            ? 'font-medium text-text'
            : 'text-text-muted',
      )}
    >
      <Clock aria-hidden className="size-3.5" />
      {t('closes', {
        when: format.dateTime(new Date(action.deadline), {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: 'numeric',
          minute: '2-digit',
          timeZone,
        }),
      })}
    </p>
  );
}

/** What an action asks, in a few words: "Choose your meal", "Book a time", "Join Kayak?". */
export function useActionTitle() {
  const t = useTranslations('actions');
  const locale = useLocale();
  return (action: TimelineAction, activity: TimelineActivity) =>
    action.source === 'organizer'
      ? pickText(action.title, locale)
      : action.moduleKey === 'rsvp'
        ? t('module.rsvp', { activity: pickText(activity.title, locale) })
        : action.moduleKey === 'change'
          ? t('module.change')
          : action.moduleKey === 'ack'
            ? pickText((activity.config.ackLabel as never) ?? null, locale) || t('module.ack')
            : t(
                `module.${action.moduleKey === 'slot' ? 'slot' : action.moduleKey === 'travel' ? 'travel' : 'menu'}`,
              );
}

/** Everything a point asks of the member, answerable right where it is shown. */
export function ActionPanel({
  tripId,
  point,
  profile,
  timeZone,
  onDone,
}: {
  tripId: string;
  point: Point;
  profile: ProfileSnapshot | null;
  timeZone: string;
  /** When the panel sits in a sheet: closes it ("Back to my trip"). */
  onDone?: () => void;
}) {
  const t = useTranslations('actions');
  const locale = useLocale();
  const actionTitle = useActionTitle();
  const call = useActionCall(tripId);
  const now = useNow({ updateInterval: 30_000 });
  const { activity } = point;
  if (!point.actions.length) return null;

  return (
    <div className="flex flex-col gap-4">
      {point.actions.map((action) => {
        const response = point.responses.get(action.id);
        const deadlinePassed = Boolean(
          action.closedAt || (action.deadline && Date.parse(action.deadline) < now.getTime()),
        );
        const title = actionTitle(action, activity);
        return (
          <section key={action.id} aria-label={title} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="text-lg font-extrabold text-text">{title}</h4>
              <Deadline action={action} timeZone={timeZone} />
            </div>
            {action.body ? (
              <p className="text-sm text-text-muted">{pickText(action.body, locale)}</p>
            ) : null}
            {action.moduleKey === 'change' ? (
              <ChangeFacts {...(action.config as unknown as ChangeAsk)} timeZone={timeZone} />
            ) : null}
            {action.kind === 'choose' && action.moduleKey === 'menu' ? (
              <DishPicker
                activity={activity}
                choice={point.choice}
                profile={profile}
                locked={deadlinePassed}
                busy={call.busy}
                deadline={action.deadline}
                timeZone={timeZone}
                defaulted={response?.status === 'defaulted'}
                {...(onDone ? { onDone } : {})}
                onSave={(value, note) =>
                  void call.run('saveChoice', {
                    activityId: activity.id,
                    value,
                    ...(note ? { note } : {}),
                  })
                }
              />
            ) : action.kind === 'choose' && action.moduleKey === 'travel' ? (
              <TravelPicker
                tripId={tripId}
                activity={activity}
                choice={point.choice}
                locked={deadlinePassed}
                defaulted={response?.status === 'defaulted'}
                deadline={action.deadline ?? null}
                timeZone={timeZone}
                onSaved={() => call.refresh()}
              />
            ) : action.kind === 'choose' && action.moduleKey === 'slot' ? (
              <SlotPicker
                point={point}
                locked={deadlinePassed}
                busy={call.busy}
                onPick={(slotId) =>
                  void call.run('saveChoice', { activityId: activity.id, value: { slotId } })
                }
                timeZone={timeZone}
              />
            ) : action.kind === 'acknowledge' ? (
              <SlideToConfirm
                label={action.moduleKey === 'change' ? t('change.seen') : title}
                hint={t('slideHint')}
                done={Boolean(response)}
                doneLabel={t('acknowledged')}
                disabled={call.busy || deadlinePassed}
                onConfirm={() =>
                  void call.run('completeAction', { actionId: action.id, value: {} })
                }
              />
            ) : action.kind === 'rsvp' ? (
              <RsvpButtons
                response={response}
                disabled={call.busy || deadlinePassed}
                onAnswer={(answer) =>
                  void call.run('completeAction', { actionId: action.id, value: { answer } })
                }
              />
            ) : action.kind === 'answer' ? (
              <AnswerForm
                action={action}
                response={response}
                disabled={call.busy || deadlinePassed}
                onSubmit={(answers) =>
                  void call.run('completeAction', { actionId: action.id, value: { answers } })
                }
              />
            ) : null}
            <OutboxNote
              tripId={tripId}
              target={action.kind === 'choose' ? activity.id : action.id}
              fn={action.kind === 'choose' ? 'saveChoice' : 'completeAction'}
            />
            {response && action.kind !== 'acknowledge' && action.kind !== 'choose' ? (
              <Stamp>
                <Check aria-hidden className="size-4" strokeWidth={3} />
                {t('done')}
              </Stamp>
            ) : null}
          </section>
        );
      })}
      {call.error ? <Notice tone="danger">{call.error}</Notice> : null}
    </div>
  );
}

function RsvpButtons({
  response,
  disabled,
  onAnswer,
}: {
  response?: MyResponse;
  disabled: boolean;
  onAnswer: (answer: 'yes' | 'no') => void;
}) {
  const t = useTranslations('common');
  const answer = response?.value.answer;
  return (
    <div className="flex gap-2" role="group">
      {(['yes', 'no'] as const).map((value) => (
        <Button
          key={value}
          variant={answer === value ? 'primary' : 'secondary'}
          aria-pressed={answer === value}
          disabled={disabled}
          onClick={() => onAnswer(value)}
          className="min-w-24"
        >
          {t(value)}
        </Button>
      ))}
    </div>
  );
}

function AnswerForm({
  action,
  response,
  disabled,
  onSubmit,
}: {
  action: TimelineAction;
  response?: MyResponse;
  disabled: boolean;
  onSubmit: (answers: Record<string, string | number | string[]>) => void;
}) {
  const t = useTranslations('actions');
  const locale = useLocale();
  const fields = (action.config.fields as AnswerField[] | undefined) ?? [];
  const [answers, setAnswers] = useState<Record<string, string | number | string[]>>(
    (response?.value.answers as Record<string, string | number | string[]> | undefined) ?? {},
  );
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(answers);
      }}
    >
      {fields.map((field) => {
        const label = pickText(field.label, locale);
        const value = answers[field.id];
        if (field.type === 'multi') {
          const list = Array.isArray(value) ? value : [];
          return (
            <fieldset key={field.id}>
              <legend className="text-sm font-medium">{label}</legend>
              {(field.options ?? []).map((o) => (
                <Checkbox
                  key={o.id}
                  checked={list.includes(o.id)}
                  label={pickText(o.label, locale)}
                  onChange={(on) =>
                    setAnswers((a) => ({
                      ...a,
                      [field.id]: on ? [...list, o.id] : list.filter((x) => x !== o.id),
                    }))
                  }
                />
              ))}
            </fieldset>
          );
        }
        return (
          <Field key={field.id} label={label}>
            {field.type === 'single' ? (
              <Select
                value={typeof value === 'string' ? value : ''}
                onChange={(e) => setAnswers((a) => ({ ...a, [field.id]: e.target.value }))}
              >
                <option value="">—</option>
                {(field.options ?? []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {pickText(o.label, locale)}
                  </option>
                ))}
              </Select>
            ) : (
              <TextInput
                type={field.type === 'number' ? 'number' : 'text'}
                value={value === undefined ? '' : String(value)}
                onChange={(e) =>
                  setAnswers((a) => ({
                    ...a,
                    [field.id]:
                      field.type === 'number'
                        ? e.target.value === ''
                          ? ''
                          : Number(e.target.value)
                        : e.target.value,
                  }))
                }
              />
            )}
          </Field>
        );
      })}
      <Button type="submit" disabled={disabled} className="w-fit">
        {response ? t('update') : t('send')}
      </Button>
    </form>
  );
}

function SlotPicker({
  point,
  locked,
  busy,
  onPick,
  timeZone,
}: {
  point: Point;
  locked: boolean;
  busy: boolean;
  onPick: (slotId: string) => void;
  timeZone: string;
}) {
  const t = useTranslations('actions');
  const format = useFormatter();
  const { sessionToken } = useParseSession();
  const config = ticketedConfigSchema.parse(point.activity.config);
  const mine = (point.choice?.value as { slotId?: string } | undefined)?.slotId;
  const { data } = useQuery({
    queryKey: ['slots', point.activity.id, point.choice?.id ?? null],
    queryFn: () =>
      cloud<{ booked: Record<string, number> }>(
        'slotAvailability',
        { activityId: point.activity.id },
        sessionToken,
      ),
    refetchInterval: 30_000,
  });
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {config.slots.map((slot) => {
        const booked = data?.booked[slot.id] ?? 0;
        const left = Math.max(0, slot.capacity - booked);
        const chosen = mine === slot.id;
        return (
          <li key={slot.id}>
            <button
              type="button"
              aria-pressed={chosen}
              disabled={locked || busy || (!chosen && left === 0)}
              onClick={() => onPick(slot.id)}
              className={cx(
                'flex w-full items-center justify-between gap-3 rounded-control border-2 px-4 py-3 text-start disabled:opacity-60',
                chosen
                  ? 'border-primary bg-primary-soft/60'
                  : 'border-border hover:border-border-strong',
              )}
            >
              <span className="font-semibold tabular-nums">
                {format.dateTime(new Date(slot.startAt), {
                  hour: 'numeric',
                  minute: '2-digit',
                  timeZone,
                })}
                {slot.label ? (
                  <span className="ms-2 font-normal text-text-muted">{slot.label}</span>
                ) : null}
              </span>
              <span className="text-sm text-text-muted">
                {chosen ? t('yourSlot') : left === 0 ? t('full') : t('placesLeft', { count: left })}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
