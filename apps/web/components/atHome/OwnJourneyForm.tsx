'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  OWN_LEG,
  transportModes,
  utcToZonedDate,
  utcToZonedTime,
  zonedDateTimeToUtc,
  type HomeLeg,
  type TransportMode,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Select, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { homeKey } from '@/lib/parse/atHome';
import { errorKey, useCloud } from '@/lib/parse/cloud';

interface Moment {
  date: string;
  time: string;
  zone: string;
}

const phoneZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const momentOf = (at: string | null | undefined, zone: string): Moment => ({
  date: at ? utcToZonedDate(new Date(at), zone) : '',
  time: at ? utcToZonedTime(new Date(at), zone) : '',
  zone,
});
const instantOf = (m: Moment) =>
  m.date && m.time ? zonedDateTimeToUtc(m.date, m.time, m.zone) : null;

/**
 * A journey that is not in the trip's plan (docs/plans/people-at-home.md,
 * section 4): the flight from one's own town. Tickets print the local time at
 * each end, so each end has its own time zone.
 */
export function OwnJourneyForm({
  tripId,
  leg,
  tripZone,
  onClose,
}: {
  tripId: string;
  leg: HomeLeg | null;
  tripZone: string;
  onClose: () => void;
}) {
  const t = useTranslations('atHome');
  const tr = useTranslations();
  const save = useCloud('saveOwnJourney', [homeKey(tripId)]);
  const [home] = useState(phoneZone);
  const [mode, setMode] = useState<TransportMode>(leg?.mode ?? 'flight');
  const [from, setFrom] = useState(leg?.from ?? '');
  const [to, setTo] = useState(leg?.to ?? '');
  const [number, setNumber] = useState(leg?.number ?? '');
  const [leaves, setLeaves] = useState(() => momentOf(leg?.startAt, leg ? tripZone : home));
  const [arrives, setArrives] = useState(() => momentOf(leg?.endAt, tripZone));
  const [zonesOpen, setZonesOpen] = useState(home !== tripZone);
  const zones = useMemo(
    () => [...new Set([tripZone, home, ...Intl.supportedValuesOf('timeZone')])],
    [tripZone, home],
  );

  const startAt = instantOf(leaves);
  const endAt = instantOf(arrives);
  const backwards = Boolean(startAt && endAt && endAt <= startAt);
  const halfTime = Boolean(arrives.date) !== Boolean(arrives.time);
  const ready = Boolean(from.trim() && to.trim() && startAt && !backwards && !halfTime);

  const submit = () =>
    save.mutate(
      {
        tripId,
        mode,
        from: from.trim(),
        to: to.trim(),
        startAt: startAt!.toISOString(),
        ...(endAt ? { endAt: endAt.toISOString() } : {}),
        ...(number.trim() ? { number: number.trim() } : {}),
        ...(leg ? { id: leg.id.slice(OWN_LEG.length) } : {}),
      },
      { onSuccess: onClose },
    );

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={leg ? t('editJourney') : t('addJourney')}
      description={t('ownBody')}
      closeLabel={tr('common.close')}
      footer={
        <Button disabled={!ready || save.isPending} onClick={submit}>
          {save.isPending ? tr('common.saving') : tr('common.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('by')}>
            <Select value={mode} onChange={(e) => setMode(e.target.value as TransportMode)}>
              {transportModes.map((m) => (
                <option key={m} value={m}>
                  {tr(`transportModes.${m}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('number')} optional optionalLabel={tr('common.optional')}>
            <TextInput
              value={number}
              maxLength={20}
              placeholder="SK 1415"
              onChange={(e) => setNumber(e.target.value)}
            />
          </Field>
          <Field label={t('from')}>
            <TextInput value={from} maxLength={80} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={t('to')}>
            <TextInput value={to} maxLength={80} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <When
          legend={t('leaves')}
          value={leaves}
          onChange={(next) => {
            setLeaves(next);
            // Most journeys arrive the day they leave.
            if (!arrives.date && next.date) setArrives((a) => ({ ...a, date: next.date }));
          }}
          zones={zonesOpen ? zones : null}
        />
        <When
          legend={t('arrives')}
          value={arrives}
          onChange={setArrives}
          zones={zonesOpen ? zones : null}
          error={backwards ? t('backwards') : null}
        />
        {zonesOpen ? (
          <p className="text-sm text-text-muted">{t('zonesHint')}</p>
        ) : (
          <Button variant="ghost" className="w-fit" onClick={() => setZonesOpen(true)}>
            {t('zonesOpen')}
          </Button>
        )}
        {save.error ? (
          <Notice tone="danger">{tr(errorKey(save.error) as 'errors.GENERIC')}</Notice>
        ) : null}
      </div>
    </Dialog>
  );
}

function When({
  legend,
  value,
  onChange,
  zones,
  error,
}: {
  legend: string;
  value: Moment;
  onChange: (next: Moment) => void;
  zones: string[] | null;
  error?: string | null;
}) {
  const t = useTranslations('atHome');
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-bold text-text">{legend}</legend>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('date')} error={error}>
          <TextInput
            type="date"
            value={value.date}
            onChange={(e) => onChange({ ...value, date: e.target.value })}
          />
        </Field>
        <Field label={t('time')}>
          <TextInput
            type="time"
            value={value.time}
            onChange={(e) => onChange({ ...value, time: e.target.value })}
          />
        </Field>
      </div>
      {zones ? (
        <Field label={t('zone')}>
          <Select value={value.zone} onChange={(e) => onChange({ ...value, zone: e.target.value })}>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replaceAll('_', ' ')}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
    </fieldset>
  );
}
