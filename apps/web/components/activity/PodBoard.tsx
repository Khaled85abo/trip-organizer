'use client';

import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { Flame, Plus, Trash2, Users } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { freeTimeConfigSchema, pickText } from '@trip-organizer/shared';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Select, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { timelineKey, type Timeline, type TimelineActivity } from '@/lib/parse/timeline';
import { fromInstant, toInstant } from '@/components/plan/helpers';

/**
 * Pods (docs/03-activity-modules.md#6--free-time-your-own-time): a live board
 * of small groups filling up, with one-tap join. Organizers see who is in
 * which pod, and who is in none.
 */
export function PodBoard({
  activity,
  timeline,
}: {
  activity: TimelineActivity;
  timeline: Timeline;
}) {
  const t = useTranslations('pods');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const config = freeTimeConfigSchema.parse(activity.config);
  const pods = timeline.pods.filter((p) => p.activityId === activity.id);
  const names = new Map(timeline.roster.map((m) => [m.id, m.displayName]));
  const me = timeline.me.memberId;
  const tz = timeline.trip.timeZone;
  const canCreate = config.memberPods || timeline.me.isOrganizer;

  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    title: '',
    emoji: '',
    meetingPoint: '',
    time: '',
    capacity: '',
    fromSuggestion: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const call = async (name: string, params: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await cloud(name, params, sessionToken);
      await queryClient.invalidateQueries({ queryKey: timelineKey(timeline.trip.id) });
      return true;
    } catch (err) {
      setError(tr(errorKey(err) as 'errors.GENERIC'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    if (!form.title.trim()) return;
    const date = fromInstant(activity.startAt, tz).date;
    const ok = await call('savePod', {
      activityId: activity.id,
      title: form.title.trim(),
      ...(form.emoji.trim() ? { emoji: form.emoji.trim() } : {}),
      ...(form.meetingPoint.trim() ? { meetingPoint: form.meetingPoint.trim() } : {}),
      ...(form.time ? { startAt: toInstant(date, form.time, tz) } : {}),
      ...(form.capacity ? { capacity: Number(form.capacity) } : {}),
      ...(form.fromSuggestion ? { fromSuggestion: form.fromSuggestion } : {}),
    });
    if (ok) {
      setCreating(false);
      setForm({
        title: '',
        emoji: '',
        meetingPoint: '',
        time: '',
        capacity: '',
        fromSuggestion: '',
      });
    }
  };

  const inAny = new Set(pods.flatMap((p) => p.members.map((m) => m.memberId)));
  const notInPod = timeline.roster.filter((m) => m.rsvp !== 'no' && !inAny.has(m.id));

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`pods-${activity.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`pods-${activity.id}`} className="font-display text-xl">
          {t('title')}
        </h3>
        {canCreate && !creating ? (
          <Button variant="secondary" onClick={() => setCreating(true)}>
            <Plus aria-hidden className="size-4" />
            {t('start')}
          </Button>
        ) : null}
      </div>

      {creating ? (
        <div className="grid gap-3 rounded-card border border-border p-4 sm:grid-cols-2">
          {config.suggestions.length ? (
            <Field label={t('fromSuggestion')} className="sm:col-span-2">
              <Select
                value={form.fromSuggestion}
                onChange={(e) => {
                  const s = config.suggestions.find((x) => x.id === e.target.value);
                  setForm((f) => ({
                    ...f,
                    fromSuggestion: e.target.value,
                    title: s ? pickText(s.title, locale) : f.title,
                    meetingPoint: s?.place?.name ?? f.meetingPoint,
                  }));
                }}
              >
                <option value="">{t('ownIdea')}</option>
                {config.suggestions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {pickText(s.title, locale)}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label={t('name')}>
            <TextInput
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={t('namePlaceholder')}
              maxLength={80}
            />
          </Field>
          <Field label={t('emoji')} optional optionalLabel={tc('optional')}>
            <TextInput
              value={form.emoji}
              onChange={(e) => setForm({ ...form, emoji: e.target.value })}
              maxLength={8}
            />
          </Field>
          <Field label={t('meetingPoint')} optional optionalLabel={tc('optional')}>
            <TextInput
              value={form.meetingPoint}
              onChange={(e) => setForm({ ...form, meetingPoint: e.target.value })}
            />
          </Field>
          <Field label={t('time')} optional optionalLabel={tc('optional')}>
            <TextInput
              type="time"
              value={form.time}
              onChange={(e) => setForm({ ...form, time: e.target.value })}
            />
          </Field>
          <Field label={t('capacity')} optional optionalLabel={tc('optional')}>
            <TextInput
              type="number"
              min={2}
              max={200}
              value={form.capacity}
              onChange={(e) => setForm({ ...form, capacity: e.target.value })}
            />
          </Field>
          <div className="flex items-end justify-end gap-2">
            <Button variant="ghost" onClick={() => setCreating(false)}>
              {tc('cancel')}
            </Button>
            <Button onClick={() => void create()} disabled={busy || !form.title.trim()}>
              {t('create')}
            </Button>
          </div>
        </div>
      ) : null}

      {pods.length === 0 ? (
        <p className="text-sm text-text-muted">{t('empty')}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {pods.map((pod) => {
            const inside = pod.members.filter((m) => m.status === 'in');
            const waiting = pod.members
              .filter((m) => m.status === 'waitlist')
              .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
            const mine = pod.members.find((m) => m.memberId === me);
            const full = Boolean(pod.capacity && inside.length >= pod.capacity);
            return (
              <motion.li layout key={pod.id} className="card relative flex flex-col gap-2 p-4">
                {full ? (
                  <span className="absolute end-3 top-3 inline-flex -rotate-6 items-center gap-1 rounded-control border-2 border-accent px-2 py-0.5 text-xs font-bold uppercase text-accent">
                    <Flame aria-hidden className="size-3.5" />
                    {t('full')}
                  </span>
                ) : null}
                <p className="pe-16 font-semibold">
                  {pod.emoji ? <span aria-hidden>{pod.emoji} </span> : null}
                  {pod.title}
                </p>
                <p className="text-sm text-text-muted">
                  {[
                    pod.startAt
                      ? format.dateTime(new Date(pod.startAt), {
                          hour: 'numeric',
                          minute: '2-digit',
                          timeZone: tz,
                        })
                      : null,
                    pod.meetingPoint,
                    pod.capacity
                      ? t('count', { count: inside.length, capacity: pod.capacity })
                      : t('countOpen', { count: inside.length }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <ul className="flex flex-wrap gap-1" aria-label={t('whoIsIn')}>
                  <AnimatePresence initial={false}>
                    {inside.map((m) => (
                      <motion.li
                        key={m.memberId}
                        initial={{ scale: 0.4, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.4, opacity: 0 }}
                      >
                        <Avatar name={names.get(m.memberId) || '?'} size="sm" />
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
                {waiting.length ? (
                  <p className="text-xs text-text-muted">
                    {t('waiting', { count: waiting.length })}
                  </p>
                ) : null}
                <div className="mt-1 flex flex-wrap gap-2">
                  {mine ? (
                    <>
                      <Badge tone={mine.status === 'in' ? 'success' : 'warning'}>
                        {mine.status === 'in' ? t('youreIn') : t('youreWaiting')}
                      </Badge>
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void call('leavePod', { podId: pod.id })}
                      >
                        {t('leave')}
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant={full ? 'secondary' : 'primary'}
                      disabled={busy}
                      onClick={() => void call('joinPod', { podId: pod.id })}
                    >
                      <Users aria-hidden className="size-4" />
                      {full ? t('joinWaitlist') : t('join')}
                    </Button>
                  )}
                  {pod.createdBy === me || timeline.me.isOrganizer ? (
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() =>
                        window.confirm(t('confirmDelete')) &&
                        void call('deletePod', { podId: pod.id })
                      }
                    >
                      <Trash2 aria-hidden className="size-4" />
                      {tc('remove')}
                    </Button>
                  ) : null}
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}
      {timeline.me.isOrganizer && notInPod.length ? (
        <p className="text-sm text-text-muted">
          {t('notInPod', { names: notInPod.map((m) => m.displayName).join(', ') })}
        </p>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </section>
  );
}
