'use client';

import {
  Accessibility,
  Banknote,
  Beer,
  CalendarDays,
  Camera,
  Car,
  Church,
  Clock,
  CreditCard,
  Footprints,
  GlassWater,
  Hand,
  HandCoins,
  MoonStar,
  Pencil,
  Phone,
  Plug,
  Store,
  Trees,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';
import {
  calendarDays,
  countryInfo,
  countryOfTimeZone,
  MAX_GOOD_TO_KNOW,
  practicalFor,
  timeZoneOffsetMs,
  utcToZonedDate,
  type CustomsNote,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { goodToKnowKey, useGoodToKnow } from '@/lib/parse/prepared';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { islamicMonth } from '@/lib/plan/checker';
import { ltr } from '@/lib/text/bidi';
import { Converter } from './Converter';
import { PhraseList } from './PhraseList';

const noteIcons: Record<CustomsNote, LucideIcon> = {
  mostlyCard: CreditCard,
  cardAndCash: CreditCard,
  carryCash: Banknote,
  foreignCards: Banknote,
  tipNone: HandCoins,
  tipRound: HandCoins,
  tipTen: HandCoins,
  tipTwenty: HandCoins,
  bargain: Store,
  ramadan: MoonStar,
  friday: Clock,
  sunday: Clock,
  lateDinner: Utensils,
  stateShops: Beer,
  noAlcohol: Beer,
  mosque: Accessibility,
  church: Church,
  shoesOff: Footprints,
  rightHand: Hand,
  askPhoto: Camera,
  publicAccess: Trees,
};

/**
 * *Good to know* (docs/plans/well-prepared.md, section 3): the destination's
 * money, sockets, customs and words. All of it but the rates, the holidays and
 * the organizers' notes is in the app, and those are kept on the phone.
 */
export function GoodToKnow({ tripId }: { tripId: string }) {
  const t = useTranslations('goodToKnow');
  const { data, isPending } = useTimeline(tripId);
  if (isPending) return <Skeleton className="h-96 rounded-card" />;
  if (!data) return <EmptyState title={t('loadError')} />;
  return <GoodToKnowView timeline={data} />;
}

function GoodToKnowView({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('goodToKnow');
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow();
  const { trip, me } = timeline;
  const tz = trip.timeZone;
  const { data } = useGoodToKnow(trip.id);
  const country = countryOfTimeZone(tz);
  const info = countryInfo(country);
  const days = calendarDays(
    utcToZonedDate(new Date(trip.startDate), tz),
    utcToZonedDate(new Date(trip.endDate), tz),
  );
  const inRamadan = days.some((d) => islamicMonth(new Date(`${d}T12:00:00Z`), tz) === 9);
  const practical = practicalFor(country, inRamadan);
  const names = useMemo(
    () => ({
      region: new Intl.DisplayNames([locale], { type: 'region' }),
      currency: new Intl.DisplayNames([locale], { type: 'currency' }),
    }),
    [locale],
  );

  // On the trip's first day, or now while it is on: clocks change between the two.
  const at = Math.max(now.getTime(), Date.parse(trip.startDate));
  const phoneZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const hours = (timeZoneOffsetMs(at, tz) - timeZoneOffsetMs(at, phoneZone)) / 3_600_000;
  const emergency = trip.settings.emergency.number;
  const language = info?.language ?? null;
  const localIsOwn = language === locale.split('-')[0];
  const holidays = data?.holidays ?? null;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <PageHero
        art="walk"
        title={t('title')}
        tagline={
          country
            ? t('tagline', { place: names.region.of(country) ?? country })
            : (trip.destination ?? undefined)
        }
      />
      <OrganizersNotes
        key={data?.notes ?? ''}
        tripId={trip.id}
        notes={data?.notes ?? null}
        canEdit={Boolean(data) && me.isOrganizer && trip.status !== 'archived'}
      />

      <section aria-labelledby="facts" className="flex flex-col gap-3">
        <SectionHeading id="facts" title={t('facts')} />
        <dl className="card grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2 sm:p-5">
          {practical?.currency ? (
            <Fact icon={Banknote} label={t('currency')}>
              {names.currency.of(practical.currency)} ({practical.currency})
            </Fact>
          ) : null}
          {info ? (
            <Fact icon={Plug} label={t('sockets')}>
              {t('socketTypes', { plugs: info.plugs.join(', '), volts: info.volts })}
            </Fact>
          ) : null}
          {practical ? (
            <Fact icon={Car} label={t('traffic')}>
              {t(practical.drivesLeft ? 'left' : 'right')}
            </Fact>
          ) : null}
          <Fact icon={Clock} label={t('time')}>
            {hours === 0
              ? t('sameTime')
              : t(hours > 0 ? 'ahead' : 'behind', { hours: Math.abs(hours) })}
          </Fact>
          {practical ? (
            <Fact icon={GlassWater} label={t('water')}>
              {t(practical.tapWaterFine ? 'waterFine' : 'waterAsk')}
            </Fact>
          ) : null}
          <Fact icon={Phone} label={t('emergency')}>
            <Link
              href={`/trips/${trip.id}/emergency`}
              className="font-bold text-primary underline-offset-2 hover:underline"
            >
              {ltr(emergency)}
            </Link>
            {practical?.eu112 && emergency !== '112' ? <> · {t('eu112')}</> : null}
            {practical?.check112 && emergency === '112' && me.isOrganizer ? (
              <p className="text-sm text-text-muted">
                {t.rich('checkEmergency', {
                  link: (chunks) => (
                    <Link
                      href={`/trips/${trip.id}/settings`}
                      className="font-bold text-primary underline-offset-2 hover:underline"
                    >
                      {chunks}
                    </Link>
                  ),
                })}
              </p>
            ) : null}
          </Fact>
          {holidays ? (
            <Fact icon={CalendarDays} label={t('holidays')}>
              {holidays.length ? (
                <ul className="flex flex-col gap-1">
                  {holidays.map((h) => (
                    <li key={`${h.date}:${h.name}`}>
                      <span className="font-bold">
                        {format.dateTime(new Date(`${h.date}T12:00:00Z`), {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'short',
                          timeZone: 'UTC',
                        })}
                      </span>{' '}
                      <bdi>{h.localName}</bdi>
                      {!localIsOwn && h.name !== h.localName ? (
                        <>
                          {' '}
                          (<bdi>{h.name}</bdi>)
                        </>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                t('noHolidays')
              )}
            </Fact>
          ) : null}
        </dl>
      </section>

      {practical?.currency && data ? (
        <Converter userId={me.userId} local={practical.currency} rates={data.rates} />
      ) : null}

      {practical ? (
        <section aria-labelledby="customs" className="flex flex-col gap-3">
          <SectionHeading id="customs" title={t('customs')} hint={t('customsHint')} />
          <ul className="card flex flex-col gap-4 p-4 sm:p-5">
            {practical.notes.map((note) => {
              const Icon = noteIcons[note];
              return (
                <li key={note} className="flex gap-3">
                  <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                  <p className="leading-relaxed text-text">{t(`notes.${note}`)}</p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {language && !localIsOwn ? <PhraseList tripId={trip.id} language={language} /> : null}
    </div>
  );
}

function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
      <div className="min-w-0">
        <dt className="text-sm text-text-muted">{label}</dt>
        <dd className="text-text">{children}</dd>
      </div>
    </div>
  );
}

/** What the organizers want everyone to know, in their own words. */
function OrganizersNotes({
  tripId,
  notes,
  canEdit,
}: {
  tripId: string;
  notes: string | null;
  canEdit: boolean;
}) {
  const t = useTranslations('goodToKnow');
  const tr = useTranslations();
  const [text, setText] = useState<string | null>(null);
  const save = useCloud<{ tripId: string; notes: string }>('saveGoodToKnow', [
    goodToKnowKey(tripId),
  ]);
  if (text !== null)
    return (
      <form
        className="card flex flex-col gap-3 p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ tripId, notes: text }, { onSuccess: () => setText(null) });
        }}
      >
        <Field label={t('ownNotes')} hint={t('ownNotesHint')}>
          <TextArea
            autoFocus
            dir="auto"
            rows={5}
            maxLength={MAX_GOOD_TO_KNOW}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        {save.error ? (
          <Notice tone="warning">{tr(errorKey(save.error) as 'errors.GENERIC')}</Notice>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={save.isPending}>
            {tr(save.isPending ? 'common.saving' : 'common.save')}
          </Button>
          <Button variant="ghost" onClick={() => setText(null)}>
            {tr('common.cancel')}
          </Button>
        </div>
      </form>
    );
  if (!notes)
    return canEdit ? (
      <Button variant="ghost" className="w-fit" onClick={() => setText('')}>
        <Pencil aria-hidden className="size-4 text-text-muted" />
        {t('addNotes')}
      </Button>
    ) : null;
  return (
    <section aria-labelledby="own-notes" className="flex flex-col gap-3">
      <SectionHeading
        id="own-notes"
        title={t('fromOrganizers')}
        action={
          canEdit ? (
            <Button variant="ghost" onClick={() => setText(notes)}>
              <Pencil aria-hidden className="size-4" />
              {tr('common.edit')}
            </Button>
          ) : null
        }
      />
      <p
        dir="auto"
        className="whitespace-pre-line rounded-card bg-primary-soft px-4 py-3 leading-relaxed text-text"
      >
        {notes}
      </p>
    </section>
  );
}
