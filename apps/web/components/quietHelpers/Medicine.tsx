'use client';

import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { utcToZonedDate } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, Select, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  homeTimeThere,
  MAX_MEDICINES,
  medicineMeals,
  type Medicine,
  type MedicineMeal,
  type MedicineTime,
} from '@/lib/medicine/schedule';
import { useMedicine } from '@/lib/medicine/useMedicine';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { useDoseTime } from './useDoseTime';

/** From this many hours between home and there, moving a time is a question for a professional. */
const ASK_FROM_HOURS = 3;
const usualTime: Record<MedicineMeal, string> = {
  breakfast: '08:00',
  lunch: '12:00',
  dinner: '18:00',
};

/**
 * Medication that follows the clock (docs/plans/quiet-helpers.md, section 5):
 * reminders the member writes for themselves. They stay on this phone; no
 * organizer knows of them. The page says plainly what a web app cannot do.
 */
export function MedicineScreen({ tripId }: { tripId: string }) {
  const t = useTranslations('medicine');
  const { data, isPending } = useTimeline(tripId);
  if (isPending) return <Skeleton className="h-96 rounded-card" />;
  if (!data) return <EmptyState title={t('loadError')} />;
  return <MedicineList timeline={data} />;
}

/** "08:00" as this language writes it. */
function useClock() {
  const format = useFormatter();
  return (time: string) =>
    format.dateTime(new Date(`2000-01-01T${time}:00Z`), {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'UTC',
    });
}

function MedicineList({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('medicine');
  const tm = useTranslations('mealKinds');
  const tc = useTranslations('common');
  const clock = useClock();
  const doseTime = useDoseTime(timeline);
  const { trip } = timeline;
  const { now, box, doses, change, answer, forget } = useMedicine(timeline);
  const [editing, setEditing] = useState<Medicine | 'new' | null>(null);
  const [notKept, setNotKept] = useState(false);

  // The day the differences are worked out for: today, or the nearest day of the trip.
  const first = utcToZonedDate(new Date(trip.startDate), trip.timeZone);
  const last = utcToZonedDate(new Date(trip.endDate), trip.timeZone);
  const today = utcToZonedDate(now, trip.timeZone);
  const day = today < first ? first : today > last ? last : today;
  const zones = useMemo(() => {
    const own = [box?.home, trip.timeZone].filter((z): z is string => Boolean(z));
    try {
      return [...new Set([...own, ...Intl.supportedValuesOf('timeZone')])].sort();
    } catch {
      return [...new Set(own)];
    }
  }, [box?.home, trip.timeZone]);

  if (!box)
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        <PageHero art="care" title={t('title')} tagline={t('tagline')} />
        <Notice tone="danger" action={<Button onClick={forget}>{t('startAgain')}</Button>}>
          {t('unreadable')}
        </Notice>
      </div>
    );

  const differs = (time: string) => homeTimeThere(day, time, box.home, trip.timeZone);
  const homeIs = (time: string) => {
    const there = differs(time);
    const words = { home: clock(time), there: clock(there.time) };
    return there.dayShift === 1
      ? t('homeIsNext', words)
      : there.dayShift === -1
        ? t('homeIsBefore', words)
        : t('homeIs', words);
  };
  const hours = differs('12:00').hours;
  const whenLine = ({ when }: Medicine) =>
    when.kind === 'meal'
      ? t('withMeal', { meal: tm(when.meal), time: clock(when.time) })
      : when.kind === 'there'
        ? t('atThere', { time: clock(when.time) })
        : hours
          ? homeIs(when.time)
          : t('atHome', { time: clock(when.time) });
  const todays = doses.filter((d) => d.day === today);

  const save = (medicine: Medicine) => {
    const kept = change((b) => ({
      ...b,
      items: b.items.some((m) => m.id === medicine.id)
        ? b.items.map((m) => (m.id === medicine.id ? medicine : m))
        : [...b.items, medicine],
    }));
    setNotKept(!kept);
    if (kept) setEditing(null);
    return kept;
  };
  const remove = (medicine: Medicine) => {
    if (!window.confirm(t('removeConfirm', { name: medicine.name }))) return;
    change((b) => ({
      ...b,
      items: b.items.filter((m) => m.id !== medicine.id),
      done: Object.fromEntries(
        Object.entries(b.done).filter(([id]) => !id.startsWith(`${medicine.id}:`)),
      ),
    }));
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <PageHero
        art="care"
        title={t('title')}
        tagline={t('tagline')}
        actions={
          box.items.length < MAX_MEDICINES ? (
            <Button onClick={() => setEditing('new')}>
              <Plus aria-hidden className="size-4" />
              {t('add')}
            </Button>
          ) : undefined
        }
      />
      <Notice>{t('cannotRing')}</Notice>

      {todays.length ? (
        <section aria-labelledby="medicine-today" className="flex flex-col gap-2">
          <SectionHeading id="medicine-today" title={t('today')} />
          <ul className="card flex flex-col divide-y divide-border/70 px-4">
            {todays.map((dose) => (
              <li key={dose.id}>
                <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
                  <input
                    type="checkbox"
                    checked={box.done[dose.id] === 'taken'}
                    onChange={(e) => answer(dose.id, e.target.checked ? 'taken' : null)}
                    className="size-6 shrink-0 accent-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-semibold text-text">
                      <bdi>{dose.medicine.name}</bdi>
                    </span>
                    <span className="text-sm text-text-muted">
                      {doseTime(dose)}
                      {box.done[dose.id] === 'left' ? ` · ${t('left')}` : null}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {box.items.length ? (
        <section aria-labelledby="medicine-list" className="flex flex-col gap-2">
          <SectionHeading id="medicine-list" title={t('yours')} />
          <ul className="card flex flex-col divide-y divide-border/70 px-4">
            {box.items.map((medicine) => (
              <li key={medicine.id} className="flex min-h-16 items-center gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold text-text">
                    <bdi>{medicine.name}</bdi>
                  </span>
                  <span className="text-sm text-text-muted">{whenLine(medicine)}</span>
                </span>
                <IconButton
                  label={t('edit', { name: medicine.name })}
                  icon={<Pencil aria-hidden className="size-4" />}
                  onClick={() => setEditing(medicine)}
                />
                <IconButton
                  label={t('remove', { name: medicine.name })}
                  icon={<Trash2 aria-hidden className="size-4" />}
                  onClick={() => remove(medicine)}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <EmptyState title={t('empty')} body={t('emptyBody')} className="py-6" />
      )}

      <section aria-labelledby="medicine-clocks" className="flex flex-col gap-3">
        <SectionHeading id="medicine-clocks" title={t('clocks')} />
        <div className="card flex flex-col gap-4 p-4 sm:p-5">
          <Field label={t('homeZone')} hint={hours ? homeIs('08:00') : t('sameTime')}>
            <Select
              value={box.home}
              onChange={(e) => change((b) => ({ ...b, home: e.target.value }))}
            >
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z.replaceAll('_', ' ')}
                </option>
              ))}
            </Select>
          </Field>
          {Math.abs(hours) >= ASK_FROM_HOURS ? <Notice>{t('askSomeone')}</Notice> : null}
        </div>
      </section>
      <p className="text-sm text-text-muted">{t('privacy')}</p>

      {editing ? (
        <MedicineForm
          start={editing === 'new' ? null : editing}
          homeIs={hours ? homeIs : null}
          error={notKept ? t('notKept') : null}
          closeLabel={tc('close')}
          onSave={save}
          onClose={() => {
            setNotKept(false);
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}

function MedicineForm({
  start,
  homeIs,
  error,
  closeLabel,
  onSave,
  onClose,
}: {
  start: Medicine | null;
  /** What a time at home is there; null while the clocks agree. */
  homeIs: ((time: string) => string) | null;
  error: string | null;
  closeLabel: string;
  onSave: (medicine: Medicine) => void;
  onClose: () => void;
}) {
  const t = useTranslations('medicine');
  const tm = useTranslations('mealKinds');
  const tc = useTranslations('common');
  const [name, setName] = useState(start?.name ?? '');
  const [kind, setKind] = useState<MedicineTime['kind']>(start?.when.kind ?? 'meal');
  const [meal, setMeal] = useState<MedicineMeal>(
    start?.when.kind === 'meal' ? start.when.meal : 'breakfast',
  );
  const [time, setTime] = useState(start?.when.time ?? usualTime.breakfast);
  const ready = Boolean(name.trim() && time);

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={start ? t('editTitle') : t('add')}
      closeLabel={closeLabel}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tc('cancel')}
          </Button>
          <Button
            disabled={!ready}
            onClick={() =>
              onSave({
                id: start?.id ?? crypto.randomUUID(),
                name: name.trim(),
                when: kind === 'meal' ? { kind, meal, time } : { kind, time },
              })
            }
          >
            {tc('save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label={t('name')} hint={t('nameHint')}>
          <TextInput value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span aria-hidden className="text-sm font-medium text-text">
            {t('when')}
          </span>
          <SegmentedControl
            label={t('when')}
            value={kind}
            onChange={setKind}
            options={[
              { value: 'meal', label: t('kinds.meal') },
              { value: 'home', label: t('kinds.home') },
              { value: 'there', label: t('kinds.there') },
            ]}
          />
          <p className="text-sm text-text-muted">{t(`kindHints.${kind}`)}</p>
        </div>
        {kind === 'meal' ? (
          <Field label={t('meal')}>
            <Select
              value={meal}
              onChange={(e) => {
                const next = e.target.value as MedicineMeal;
                // The usual time follows the meal until the member sets their own.
                if (time === usualTime[meal]) setTime(usualTime[next]);
                setMeal(next);
              }}
            >
              {medicineMeals.map((m) => (
                <option key={m} value={m}>
                  {tm(m)}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field
          label={kind === 'meal' ? t('timeWithoutMeal') : t('time')}
          hint={kind === 'home' && time && homeIs ? homeIs(time) : undefined}
        >
          <TextInput
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="max-w-40"
          />
        </Field>
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
