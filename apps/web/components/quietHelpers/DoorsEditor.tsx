'use client';

import { Pencil } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { DoorKind, TripDoorView } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Select, TextArea } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { doorDate, doorDays } from '@/lib/doors/calendar';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { doorsKey, useTripDoors } from '@/lib/parse/quietHelpers';
import { useTimeline, type TripInfo } from '@/lib/parse/timeline';

/**
 * What stands behind each door of the advent calendar, for organizers
 * (docs/plans/quiet-helpers.md, section 7). A door left alone is filled from
 * the trip, so nothing here has to be written.
 */
export function DoorsEditor({ trip }: { trip: TripInfo }) {
  const t = useTranslations('doors');
  const tr = useTranslations();
  const format = useFormatter();
  const { data: doors, error } = useTripDoors(trip.id, { daysLeft: 'edit' });
  const [editing, setEditing] = useState<number | null>(null);
  if (error) return <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice>;
  if (!doors) return <Skeleton className="h-64 rounded-control" />;
  const dateOf = (door: number) =>
    format.dateTime(doorDate(trip.startDate, trip.timeZone, door), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  const summary = (door: TripDoorView | undefined) =>
    !door
      ? t('fromTrip')
      : door.member
        ? [door.member.name, door.text].filter(Boolean).join(': ')
        : door.text;

  return (
    <>
      <ul className="flex flex-col divide-y divide-border/70">
        {doorDays(trip.settings.doors).map((n) => {
          const door = doors.find((d) => d.daysLeft === n);
          const date = dateOf(n);
          return (
            <li key={n} className="flex min-h-14 items-center gap-3 py-1.5">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-text">
                  {n ? date : t('departure', { date })}
                </span>
                <span
                  dir="auto"
                  className={
                    door
                      ? 'block truncate text-sm text-text'
                      : 'block truncate text-sm text-text-muted'
                  }
                >
                  {summary(door)}
                </span>
              </span>
              <IconButton
                label={t('edit', { date })}
                icon={<Pencil aria-hidden className="size-4" />}
                onClick={() => setEditing(n)}
              />
            </li>
          );
        })}
      </ul>
      {editing === null ? null : (
        <DoorForm
          tripId={trip.id}
          daysLeft={editing}
          title={t('edit', { date: dateOf(editing) })}
          door={doors.find((d) => d.daysLeft === editing)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function DoorForm({
  tripId,
  daysLeft,
  title,
  door,
  onClose,
}: {
  tripId: string;
  daysLeft: number;
  title: string;
  door: TripDoorView | undefined;
  onClose: () => void;
}) {
  const t = useTranslations('doors');
  const tr = useTranslations();
  const { data: timeline } = useTimeline(tripId);
  const save = useCloud('saveTripDoor', [doorsKey(tripId)]);
  const [kind, setKind] = useState<DoorKind | 'trip'>(door?.kind ?? 'trip');
  const [text, setText] = useState(door?.text ?? '');
  const [memberId, setMemberId] = useState(door?.member?.id ?? '');
  const limit = kind === 'member' ? 140 : 280;
  const words = text.trim();
  const ready =
    words.length <= limit &&
    (kind === 'trip' || (kind === 'note' ? words.length > 0 : Boolean(memberId)));
  const content =
    kind === 'trip'
      ? null
      : kind === 'note'
        ? { kind, text: words }
        : { kind, memberId, ...(words ? { text: words } : {}) };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      closeLabel={tr('common.close')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr('common.cancel')}
          </Button>
          <Button
            disabled={!ready || save.isPending}
            onClick={() => save.mutate({ tripId, daysLeft, content }, { onSuccess: onClose })}
          >
            {save.isPending ? tr('common.saving') : tr('common.save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <SegmentedControl
          label={t('behind')}
          value={kind}
          onChange={setKind}
          options={[
            { value: 'trip', label: t('kinds.trip') },
            { value: 'note', label: t('kinds.note') },
            { value: 'member', label: t('kinds.member') },
          ]}
        />
        {kind === 'trip' ? <p className="text-text-muted">{t('tripHint')}</p> : null}
        {kind === 'member' ? (
          <Field label={t('who')}>
            <Select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="" disabled>
                {t('choose')}
              </option>
              {timeline?.roster.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {kind === 'trip' ? null : (
          <Field
            label={t('text')}
            hint={kind === 'member' ? t('memberHint') : undefined}
            optional={kind === 'member'}
            optionalLabel={tr('common.optional')}
          >
            <TextArea
              value={text}
              maxLength={limit}
              rows={3}
              dir="auto"
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
        )}
        {save.error ? (
          <Notice tone="danger">{tr(errorKey(save.error) as 'errors.GENERIC')}</Notice>
        ) : null}
      </div>
    </Dialog>
  );
}
