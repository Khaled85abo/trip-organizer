'use client';

import { Plus, Send, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  countryOfTimeZone,
  currencyOf,
  destinationLanguage,
  languages,
  MAX_VENUES,
  pickText,
  productionLocales,
  utcToZonedDate,
  utcToZonedTime,
  zonedDateTimeToUtc,
  type AskVenuesInput,
  type Language,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Select, Switch, TextArea, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import type { Timeline } from '@/lib/parse/timeline';
import { readAmount } from '@/lib/prepared/money';
import { CurrencySelect } from './CurrencySelect';

export interface VenueDraft {
  key: number;
  name: string;
  email: string;
  locale: Language;
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The rows that are filled in; null while one is only half there. */
export function readyVenues(rows: VenueDraft[]): AskVenuesInput['venues'] | null {
  const used = rows.filter((v) => v.name.trim() || v.email.trim());
  if (!used.length || used.some((v) => !v.name.trim() || !EMAIL.test(v.email.trim()))) return null;
  const emails = used.map((v) => v.email.trim().toLowerCase());
  if (new Set(emails).size !== emails.length) return null;
  return used.map((v) => ({ name: v.name.trim(), email: v.email.trim(), locale: v.locale }));
}

/** Up to eight venues: a name, an address, and the language they are written to in. */
export function VenueRows({
  rows,
  onChange,
  max,
  language,
}: {
  rows: VenueDraft[];
  onChange: (rows: VenueDraft[]) => void;
  max: number;
  language: Language;
}) {
  const t = useTranslations('venues');
  const set = (key: number, patch: Partial<VenueDraft>) =>
    onChange(rows.map((v) => (v.key === key ? { ...v, ...patch } : v)));
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {rows.map((v, i) => (
          <li key={v.key}>
            <fieldset className="grid gap-3 rounded-control bg-surface-sunken/60 p-3 sm:grid-cols-[1fr_1fr_9rem_auto] sm:items-end">
              <legend className="sr-only">{t('venueN', { n: i + 1 })}</legend>
              <Field label={t('venueName')}>
                <TextInput
                  value={v.name}
                  maxLength={120}
                  onChange={(e) => set(v.key, { name: e.target.value })}
                />
              </Field>
              <Field label={t('venueEmail')}>
                <TextInput
                  type="email"
                  dir="ltr"
                  value={v.email}
                  maxLength={200}
                  onChange={(e) => set(v.key, { email: e.target.value })}
                />
              </Field>
              <Field label={t('venueLanguage')}>
                <Select
                  value={v.locale}
                  onChange={(e) => set(v.key, { locale: e.target.value as Language })}
                >
                  {productionLocales.map((l) => (
                    <option key={l} value={l} lang={l}>
                      {languages[l].name}
                    </option>
                  ))}
                </Select>
              </Field>
              <IconButton
                label={t('removeVenue', { n: i + 1 })}
                icon={<X aria-hidden className="size-5" />}
                disabled={rows.length === 1}
                onClick={() => onChange(rows.filter((x) => x.key !== v.key))}
              />
            </fieldset>
          </li>
        ))}
      </ul>
      {rows.length < max ? (
        <Button
          variant="secondary"
          className="w-fit"
          onClick={() =>
            onChange([
              ...rows,
              {
                key: Math.max(0, ...rows.map((v) => v.key)) + 1,
                name: '',
                email: '',
                locale: language,
              },
            ])
          }
        >
          <Plus aria-hidden className="size-4" />
          {t('addVenue')}
        </Button>
      ) : null}
    </div>
  );
}

/** One question for several venues. */
export function AskVenuesDialog({
  timeline,
  pending,
  error,
  onClose,
  onAsk,
}: {
  timeline: Timeline;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onAsk: (input: AskVenuesInput) => void;
}) {
  const t = useTranslations('venues');
  const tc = useTranslations('common');
  const locale = useLocale();
  const { trip, activities, roster } = timeline;
  const tz = trip.timeZone;
  const language = destinationLanguage(tz);
  const [opened] = useState(() => Date.now());
  const steps = activities.filter(
    (a) => Date.parse(a.startAt) > opened && a.type !== 'briefing' && a.status !== 'cancelled',
  );
  // Meals are what most ask for.
  const first = steps.find((a) => a.type === 'meal');
  const from = (a: (typeof steps)[number] | undefined) => ({
    stepId: a?.id ?? '',
    title: a ? pickText(a.title, locale) : '',
    date: a
      ? utcToZonedDate(new Date(a.startAt), tz)
      : utcToZonedDate(new Date(trip.startDate), tz),
    time: a ? utcToZonedTime(new Date(a.startAt), tz) : '19:00',
  });
  const [q, setQ] = useState(() => ({
    ...from(first),
    people: String(Math.max(1, roster.filter((m) => m.rsvp !== 'no').length)),
    budget: '',
    currency: currencyOf(countryOfTimeZone(tz)) ?? 'EUR',
    wishes: '',
    withNeeds: true,
    phone: '',
    email: '',
  }));
  const set = (patch: Partial<typeof q>) => setQ({ ...q, ...patch });
  const [rows, setRows] = useState<VenueDraft[]>(() =>
    [1, 2].map((key) => ({ key, name: '', email: '', locale: language })),
  );
  const venues = readyVenues(rows);
  const people = Math.round(readAmount(q.people) ?? 0);
  const budget = readAmount(q.budget);
  const startAt = q.date && q.time ? zonedDateTimeToUtc(q.date, q.time, tz) : null;
  const past = startAt !== null && startAt.getTime() <= opened;
  const ready =
    venues &&
    q.title.trim() &&
    startAt &&
    !past &&
    people >= 1 &&
    people <= 1000 &&
    (!q.budget.trim() || budget) &&
    (!q.email.trim() || EMAIL.test(q.email.trim()));

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      size="xl"
      title={t('askTitle')}
      description={t('askBody')}
      closeLabel={tc('close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tc('cancel')}
          </Button>
          <Button
            disabled={!ready || pending}
            onClick={() =>
              onAsk({
                tripId: trip.id,
                ...(q.stepId ? { activityId: q.stepId } : {}),
                title: q.title.trim(),
                startAt: startAt!.toISOString(),
                people,
                ...(budget ? { budget: { amount: budget, currency: q.currency } } : {}),
                wishes: q.wishes.trim(),
                withNeeds: q.withNeeds,
                contact: {
                  ...(q.phone.trim() ? { phone: q.phone.trim() } : {}),
                  ...(q.email.trim() ? { email: q.email.trim() } : {}),
                },
                venues: venues!,
              })
            }
          >
            <Send aria-hidden className="size-4 rtl:-scale-x-100" />
            {pending
              ? t('sending')
              : venues
                ? t('sendTo', { count: venues.length })
                : t('sendToNone')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('step')} hint={t('stepHint')} className="sm:col-span-2">
            <Select
              value={q.stepId}
              onChange={(e) => set(from(steps.find((a) => a.id === e.target.value)))}
            >
              <option value="">{t('noStep')}</option>
              {steps.map((a) => (
                <option key={a.id} value={a.id}>
                  {pickText(a.title, locale)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('what')} hint={t('whatHint')} className="sm:col-span-2">
            <TextInput
              value={q.title}
              maxLength={120}
              onChange={(e) => set({ title: e.target.value })}
            />
          </Field>
          <Field label={t('date')} error={past ? t('past') : null}>
            <TextInput type="date" value={q.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label={t('time')}>
            <TextInput type="time" value={q.time} onChange={(e) => set({ time: e.target.value })} />
          </Field>
          <Field label={t('people')}>
            <TextInput
              inputMode="numeric"
              dir="ltr"
              value={q.people}
              onChange={(e) => set({ people: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-[1fr_1.2fr] items-end gap-2">
            <Field label={t('budget')} optional optionalLabel={tc('optional')}>
              <TextInput
                inputMode="decimal"
                dir="ltr"
                value={q.budget}
                onChange={(e) => set({ budget: e.target.value })}
              />
            </Field>
            <Field label={t('currency')}>
              <CurrencySelect value={q.currency} onChange={(currency) => set({ currency })} />
            </Field>
          </div>
          <Field
            label={t('wishes')}
            optional
            optionalLabel={tc('optional')}
            className="sm:col-span-2"
          >
            <TextArea
              dir="auto"
              maxLength={1000}
              value={q.wishes}
              placeholder={t('wishesPlaceholder')}
              onChange={(e) => set({ wishes: e.target.value })}
            />
          </Field>
          <div className="sm:col-span-2">
            <Switch
              label={t('withNeeds')}
              description={t('withNeedsHint')}
              checked={q.withNeeds}
              onChange={(withNeeds) => set({ withNeeds })}
            />
          </div>
          <Field label={t('yourPhone')} optional optionalLabel={tc('optional')}>
            <TextInput
              inputMode="tel"
              dir="ltr"
              value={q.phone}
              maxLength={32}
              onChange={(e) => set({ phone: e.target.value })}
            />
          </Field>
          <Field label={t('yourEmail')} optional optionalLabel={tc('optional')}>
            <TextInput
              type="email"
              dir="ltr"
              value={q.email}
              maxLength={200}
              onChange={(e) => set({ email: e.target.value })}
            />
          </Field>
        </div>
        <section aria-labelledby="to-whom" className="flex flex-col gap-3">
          <h3 id="to-whom" className="font-bold text-text">
            {t('toWhom')}
          </h3>
          <VenueRows rows={rows} onChange={setRows} max={MAX_VENUES} language={language} />
        </section>
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
