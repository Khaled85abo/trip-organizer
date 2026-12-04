'use client';

import {
  CircleCheck,
  ClipboardList,
  MessageSquareText,
  Pencil,
  Plus,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  newLocalId,
  saveActionInputSchema,
  type AnswerField,
  type OrganizerActionKind,
} from '@trip-organizer/shared';
import { FactIcon } from '@/components/activity/ActivityFacts';
import { Button } from '@/components/ui/Button';
import { Field, Select, Switch, TextArea, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useQueryClient } from '@tanstack/react-query';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { timelineKey, type TimelineAction } from '@/lib/parse/timeline';
import { compact, fromInstant, toInstant } from './helpers';

/** The fact-row icons of design/, one per kind of question. */
const kindIcons: Record<OrganizerActionKind, LucideIcon> = {
  acknowledge: CircleCheck,
  rsvp: ClipboardList,
  answer: MessageSquareText,
};
const kindHues = { acknowledge: 'teal', rsvp: 'orange', answer: 'blue' } as const;

interface ActionDraft {
  actionId?: string;
  kind: OrganizerActionKind;
  title: string;
  body: string;
  required: boolean;
  deadlineDate: string;
  deadlineTime: string;
  audience: 'everyone' | 'participants';
  fallback: 'keep_open' | 'decline' | 'default_yes' | 'default_no';
  fields: {
    id: string;
    label: string;
    type: AnswerField['type'];
    required: boolean;
    options: string;
  }[];
}

const empty = (): ActionDraft => ({
  kind: 'acknowledge',
  title: '',
  body: '',
  required: true,
  deadlineDate: '',
  deadlineTime: '',
  audience: 'everyone',
  fallback: 'keep_open',
  fields: [],
});

function draftOf(action: TimelineAction, timeZone: string): ActionDraft {
  const deadline = fromInstant(action.deadline, timeZone);
  const fallback =
    action.fallback.type === 'default'
      ? action.fallback.defaultValue?.answer === 'yes'
        ? 'default_yes'
        : 'default_no'
      : (action.fallback.type as ActionDraft['fallback']);
  const fields = ((action.config.fields as AnswerField[] | undefined) ?? []).map((f) => ({
    id: f.id,
    label: f.label.default,
    type: f.type,
    required: f.required,
    options: (f.options ?? []).map((o) => o.label.default).join(', '),
  }));
  return {
    actionId: action.id,
    kind: action.kind as OrganizerActionKind,
    title: action.title?.default ?? '',
    body: action.body?.default ?? '',
    required: action.required,
    deadlineDate: deadline.date,
    deadlineTime: deadline.time,
    audience: action.audience,
    fallback,
    fields,
  };
}

/**
 * What an organizer asks on top of the module's own actions: "I'll bring my
 * swimsuit" (acknowledge), "Join the boat tour?" (rsvp) or a short form
 * (answer). Each is required or optional, with a deadline and a fallback.
 */
export function ActivityActions({
  tripId,
  activityId,
  optIn,
  timeZone,
  actions,
  defaultDate,
  hideHeading,
}: {
  tripId: string;
  activityId?: string;
  optIn?: boolean;
  timeZone: string;
  actions: TimelineAction[];
  defaultDate: string;
  /** The caller shows the section's heading itself. */
  hideHeading?: boolean;
}) {
  const t = useTranslations('plan.actions');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<ActionDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = actions.filter(
    (a) => a.source === 'organizer' && (a.activityId ?? null) === (activityId ?? null),
  );

  const refresh = () => queryClient.invalidateQueries({ queryKey: timelineKey(tripId) });

  const save = async () => {
    if (!draft) return;
    const input = compact({
      tripId,
      activityId,
      actionId: draft.actionId,
      kind: draft.kind,
      title: { default: draft.title.trim() },
      body: draft.body.trim() ? { default: draft.body.trim() } : undefined,
      required: draft.required,
      deadline: toInstant(draft.deadlineDate, draft.deadlineTime, timeZone),
      audience: optIn ? draft.audience : 'everyone',
      fallback:
        draft.fallback === 'default_yes' || draft.fallback === 'default_no'
          ? {
              type: 'default',
              defaultValue: { answer: draft.fallback === 'default_yes' ? 'yes' : 'no' },
            }
          : { type: draft.fallback },
      config:
        draft.kind === 'answer'
          ? {
              fields: draft.fields.map((f) =>
                compact({
                  id: f.id,
                  label: { default: f.label.trim() },
                  type: f.type,
                  required: f.required,
                  options:
                    f.type === 'single' || f.type === 'multi'
                      ? f.options
                          .split(',')
                          .map((o) => o.trim())
                          .filter(Boolean)
                          .map((label, i) => ({ id: `o${i + 1}`, label: { default: label } }))
                      : undefined,
                }),
              ),
            }
          : undefined,
    });
    const parsed = saveActionInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(
        issue?.path[0] === 'title'
          ? t('errors.title')
          : `${issue?.path.join(' › ')}: ${issue?.message}`,
      );
      return;
    }
    setBusy(true);
    try {
      await cloud('saveAction', parsed.data, sessionToken);
      setDraft(null);
      setError(null);
      await refresh();
    } catch (err) {
      setError(errorDetail(err) ?? tr(errorKey(err) as 'errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (actionId: string) => {
    if (!window.confirm(t('confirmDelete'))) return;
    await cloud('deleteAction', { actionId }, sessionToken).catch(() => undefined);
    await refresh();
  };

  return (
    <section className="flex flex-col gap-3">
      {hideHeading ? null : (
        <>
          <h3 className="font-bold">{activityId ? t('title') : t('tripTitle')}</h3>
          <p className="text-sm text-text-muted">{t('body')}</p>
        </>
      )}
      {mine.length ? (
        <ul className="flex flex-col gap-2">
          {mine.map((a) => (
            <li
              key={a.id}
              className="flex items-center gap-3 rounded-control bg-surface-raised/80 py-2 pe-1 ps-3 ring-1 ring-inset ring-border/70"
            >
              <FactIcon
                Icon={kindIcons[a.kind as OrganizerActionKind] ?? ClipboardList}
                hue={kindHues[a.kind as OrganizerActionKind] ?? 'blue'}
                className="size-6 shrink-0"
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold leading-snug text-text">{a.title?.default}</span>
                <span className="text-xs text-text-muted">
                  {t(`kinds.${a.kind as OrganizerActionKind}`)}
                  {a.required ? ` · ${t('required')}` : ''}
                </span>
              </span>
              <IconButton
                label={tc('edit')}
                icon={<Pencil className="size-4" />}
                onClick={() => setDraft(draftOf(a, timeZone))}
              />
              <IconButton
                label={tc('remove')}
                icon={<Trash2 className="size-4" />}
                onClick={() => void remove(a.id)}
              />
            </li>
          ))}
        </ul>
      ) : null}

      {draft ? (
        <div className="flex flex-col gap-4 rounded-card border border-border p-4">
          <SegmentedControl
            label={t('kind')}
            value={draft.kind}
            onChange={(kind) => setDraft({ ...draft, kind, fallback: 'keep_open' })}
            options={(['acknowledge', 'rsvp', 'answer'] as const).map((k) => ({
              value: k,
              label: t(`kinds.${k}`),
            }))}
          />
          <p className="text-sm text-text-muted">{t(`kindHints.${draft.kind}`)}</p>
          <Field label={t('fields.title')}>
            <TextInput
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder={t(`placeholders.${draft.kind}`)}
            />
          </Field>
          <Field label={t('fields.body')} optional optionalLabel={tc('optional')}>
            <TextArea
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            />
          </Field>
          {draft.kind === 'answer' ? (
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-medium">{t('questions')}</legend>
              {draft.fields.map((f, i) => {
                const setField = (patch: Partial<typeof f>) =>
                  setDraft({
                    ...draft,
                    fields: draft.fields.map((x, j) => (j === i ? { ...x, ...patch } : x)),
                  });
                return (
                  <div
                    key={f.id}
                    className="grid items-end gap-3 rounded-control bg-surface-sunken p-3 sm:grid-cols-[2fr_1fr_auto]"
                  >
                    <Field label={t('fields.question')}>
                      <TextInput
                        value={f.label}
                        onChange={(e) => setField({ label: e.target.value })}
                      />
                    </Field>
                    <Field label={t('fields.type')}>
                      <Select
                        value={f.type}
                        onChange={(e) => setField({ type: e.target.value as AnswerField['type'] })}
                      >
                        {(['text', 'number', 'single', 'multi'] as const).map((ty) => (
                          <option key={ty} value={ty}>
                            {t(`types.${ty}`)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <IconButton
                      label={tc('remove')}
                      icon={<Trash2 className="size-4" />}
                      onClick={() =>
                        setDraft({ ...draft, fields: draft.fields.filter((_, j) => j !== i) })
                      }
                    />
                    {f.type === 'single' || f.type === 'multi' ? (
                      <Field
                        label={t('fields.options')}
                        hint={t('fields.optionsHint')}
                        className="sm:col-span-3"
                      >
                        <TextInput
                          value={f.options}
                          onChange={(e) => setField({ options: e.target.value })}
                        />
                      </Field>
                    ) : null}
                  </div>
                );
              })}
              <Button
                variant="ghost"
                className="w-fit"
                onClick={() =>
                  setDraft({
                    ...draft,
                    fields: [
                      ...draft.fields,
                      { id: newLocalId(), label: '', type: 'text', required: true, options: '' },
                    ],
                  })
                }
              >
                <Plus aria-hidden className="size-4" />
                {t('addQuestion')}
              </Button>
            </fieldset>
          ) : null}
          <Switch
            label={t('fields.required')}
            description={t('fields.requiredHint')}
            checked={draft.required}
            onChange={(required) => setDraft({ ...draft, required })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fields.deadlineDate')} optional optionalLabel={tc('optional')}>
              <TextInput
                type="date"
                value={draft.deadlineDate}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    deadlineDate: e.target.value,
                    deadlineTime: draft.deadlineTime || '18:00',
                  })
                }
              />
            </Field>
            <Field label={t('fields.deadlineTime')} optional optionalLabel={tc('optional')}>
              <TextInput
                type="time"
                value={draft.deadlineTime}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    deadlineTime: e.target.value,
                    deadlineDate: draft.deadlineDate || defaultDate,
                  })
                }
              />
            </Field>
            <Field
              label={t('fields.fallback')}
              hint={t('fields.fallbackHint')}
              className="sm:col-span-2"
            >
              <Select
                value={draft.fallback}
                onChange={(e) =>
                  setDraft({ ...draft, fallback: e.target.value as ActionDraft['fallback'] })
                }
              >
                <option value="keep_open">{t('fallbacks.keep_open')}</option>
                <option value="decline">{t('fallbacks.decline')}</option>
                {draft.kind === 'rsvp' ? (
                  <>
                    <option value="default_yes">{t('fallbacks.default_yes')}</option>
                    <option value="default_no">{t('fallbacks.default_no')}</option>
                  </>
                ) : null}
              </Select>
            </Field>
            {optIn ? (
              <Field label={t('fields.audience')} className="sm:col-span-2">
                <Select
                  value={draft.audience}
                  onChange={(e) =>
                    setDraft({ ...draft, audience: e.target.value as ActionDraft['audience'] })
                  }
                >
                  <option value="everyone">{t('audiences.everyone')}</option>
                  <option value="participants">{t('audiences.participants')}</option>
                </Select>
              </Field>
            ) : null}
          </div>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDraft(null)}>
              {tc('cancel')}
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy ? tc('saving') : t('save')}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" className="w-fit" onClick={() => setDraft(empty())}>
          <Plus aria-hidden className="size-4" />
          {t('add')}
        </Button>
      )}
    </section>
  );
}
