'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, Printer } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import {
  pickText,
  tagKinds,
  type TagKind,
  type TripTag,
  type TripTags,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Checkbox, Field, Select, Switch, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { PrintSheet } from '@/components/ui/PrintSheet';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { tagsKey, useTripTags } from '@/lib/parse/prepared';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { TagSheet, type PrintedTag } from './TagSheet';

/**
 * Badges, wristbands and luggage tags (docs/plans/well-prepared.md, section 6):
 * who to call when one is found, which to print and for whom, and the way to
 * end one that is lost.
 */
export function Tags({ tripId }: { tripId: string }) {
  const t = useTranslations('tags');
  const te = useTranslations();
  const { data: timeline } = useTimeline(tripId);
  const { data, error } = useTripTags(tripId, Boolean(timeline?.me.isOrganizer));
  if (timeline && !timeline.me.isOrganizer) return <EmptyState title={t('organizersOnly')} />;
  if (error && !data) return <EmptyState title={te(errorKey(error) as 'errors.GENERIC')} />;
  if (!data || !timeline) return <Skeleton className="h-96 rounded-card" />;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Link
        href={`/trips/${tripId}/people`}
        className="-my-2 inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-text-muted hover:text-text"
      >
        <ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />
        {te('tripNav.people')}
      </Link>
      <PageHero art="ticket" title={t('title')} tagline={t('tagline')} />
      {timeline.trip.status === 'archived' ? <Notice>{t('archived')}</Notice> : null}
      <CallNumber tripId={tripId} phone={data.phone} />
      {data.phone ? <Print timeline={timeline} data={data} /> : null}
      {data.tags.length ? <InUse timeline={timeline} tags={data.tags} /> : null}
    </div>
  );
}

function CallNumber({ tripId, phone }: { tripId: string; phone: string | null }) {
  const t = useTranslations('tags');
  const te = useTranslations();
  const [value, setValue] = useState(phone ?? '');
  const save = useCloud('saveTagPhone', [tagsKey(tripId)]);
  const clean = value.trim();
  const good = /^[+0-9 ()\-./]{5,32}$/.test(clean);
  return (
    <form
      className="card flex flex-col gap-3 p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (good) save.mutate({ tripId, phone: clean });
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t('phone')} className="min-w-56 flex-1">
          <TextInput
            type="tel"
            dir="ltr"
            autoComplete="tel"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="+46 70 123 45 67"
          />
        </Field>
        {clean !== (phone ?? '') ? (
          <Button type="submit" disabled={!good || save.isPending}>
            {te('common.save')}
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-text-muted">{t('phoneHint')}</p>
      {save.error ? (
        <Notice tone="danger">{te(errorKey(save.error) as 'errors.GENERIC')}</Notice>
      ) : null}
    </form>
  );
}

function Print({ timeline, data }: { timeline: Timeline; data: TripTags }) {
  const t = useTranslations('tags');
  const te = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const queryClient = useQueryClient();
  const { trip } = timeline;
  const [kind, setKind] = useState<TagKind>('badge');
  const [only, setOnly] = useState<Set<string> | null>(null);
  const [withTrip, setWithTrip] = useState(true);
  const [withPhone, setWithPhone] = useState(true);
  const [printing, setPrinting] = useState(0);
  const make = useCloud<
    { tripId: string; kind: TagKind; memberIds: string[] },
    { tags: TripTag[] }
  >('makeTags');

  const people = timeline.roster
    .filter((m) => m.rsvp !== 'no')
    .sort((a, b) => a.displayName.localeCompare(b.displayName, locale));
  const chosen = people.filter((m) => !only || only.has(m.id));
  const tagOf = new Map(data.tags.filter((x) => x.kind === kind).map((x) => [x.memberId, x]));
  const without = chosen.filter((m) => !tagOf.has(m.id));
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const printed = chosen.flatMap((m): PrintedTag[] => {
    const tag = tagOf.get(m.id);
    return tag ? [{ id: tag.id, name: m.displayName, url: `${origin}/t/${tag.token}` }] : [];
  });
  const sheet = {
    kind,
    trip: withTrip
      ? {
          title: pickText(trip.title, locale),
          dates: format.dateTimeRange(new Date(trip.startDate), new Date(trip.endDate), {
            day: 'numeric',
            month: 'long',
            timeZone: trip.timeZone,
          }),
        }
      : null,
    phone: withPhone ? data.phone : null,
  };

  // The dialog opens once the new codes are on the sheet.
  useEffect(() => {
    if (!printing) return;
    const timer = setTimeout(() => window.print(), 150);
    return () => clearTimeout(timer);
  }, [printing]);
  const print = () => {
    if (!without.length) return setPrinting((n) => n + 1);
    make.mutate(
      { tripId: trip.id, kind, memberIds: chosen.map((m) => m.id) },
      {
        onSuccess: ({ tags }) => {
          queryClient.setQueryData<TripTags>(tagsKey(trip.id), (old) =>
            old
              ? {
                  ...old,
                  tags: [...old.tags.filter((o) => !tags.some((n) => n.id === o.id)), ...tags],
                }
              : old,
          );
          setPrinting((n) => n + 1);
        },
      },
    );
  };

  return (
    <section aria-labelledby="print" className="flex flex-col gap-3">
      <SectionHeading id="print" title={t('print')} hint={t('printHint')} />
      <div className="card flex flex-col gap-5 p-4 sm:p-5">
        <SegmentedControl
          label={t('what')}
          value={kind}
          onChange={setKind}
          options={tagKinds.map((k) => ({ value: k, label: t(`kinds.${k}`) }))}
        />
        <p className="text-sm text-text-muted">{t(`about.${kind}`)}</p>
        {kind === 'badge' ? (
          <Switch label={t('withTrip')} checked={withTrip} onChange={setWithTrip} />
        ) : null}
        <Switch
          label={t('withPhone')}
          description={t('withPhoneHint')}
          checked={withPhone}
          onChange={setWithPhone}
        />
        <details>
          <summary className="min-h-8 cursor-pointer font-bold text-primary">
            {t('who', { count: chosen.length, all: people.length })}
          </summary>
          <div className="mt-3 flex flex-col gap-2">
            <Button
              variant="secondary"
              className="self-start"
              onClick={() => setOnly(only ? null : new Set())}
            >
              {t(only ? 'all' : 'nobody')}
            </Button>
            <ul className="grid gap-x-4 sm:grid-cols-2">
              {people.map((m) => (
                <li key={m.id}>
                  <Checkbox
                    label={<bdi>{m.displayName}</bdi>}
                    checked={!only || only.has(m.id)}
                    onChange={(on) => {
                      const next = new Set(only ?? people.map((p) => p.id));
                      if (on) next.add(m.id);
                      else next.delete(m.id);
                      setOnly(next.size === people.length ? null : next);
                    }}
                  />
                </li>
              ))}
            </ul>
          </div>
        </details>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-text">{t('preview')}</span>
          <div
            data-theme={trip.themeId}
            data-mode="light"
            className="-mx-4 overflow-x-auto bg-none px-4 pb-2 sm:mx-0 sm:px-0"
          >
            <TagSheet
              {...sheet}
              tags={[
                printed[0] ?? {
                  id: 'example',
                  name: (chosen[0] ?? people[0])?.displayName ?? '',
                  // As long as a real address, so the example looks like the print.
                  url: `${origin}/t/${'x'.repeat(22)}`,
                },
              ]}
            />
          </div>
        </div>
        {make.error ? (
          <Notice tone="danger">{te(errorKey(make.error) as 'errors.GENERIC')}</Notice>
        ) : null}
        <Button
          size="lg"
          className="self-start"
          disabled={
            !chosen.length || make.isPending || (trip.status === 'archived' && without.length > 0)
          }
          onClick={print}
        >
          <Printer aria-hidden className="size-5" />
          {t('printCount', { count: chosen.length })}
        </Button>
        <p className="text-sm text-text-muted">{t('paper')}</p>
      </div>
      {printed.length ? (
        <PrintSheet themeId={trip.themeId}>
          <TagSheet {...sheet} tags={printed} />
        </PrintSheet>
      ) : null}
    </section>
  );
}

function InUse({ timeline, tags }: { timeline: Timeline; tags: TripTag[] }) {
  const t = useTranslations('tags');
  const te = useTranslations();
  const tc = useTranslations('common');
  const locale = useLocale();
  const [ending, setEnding] = useState<TripTag | null>(null);
  const end = useCloud('endTag', [tagsKey(timeline.trip.id)]);
  const [memberId, setMemberId] = useState('');
  const owners = timeline.roster
    .filter((m) => tags.some((tag) => tag.memberId === m.id))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, locale));
  const owner = owners.find((m) => m.id === memberId);
  const rows = tags
    .filter((tag) => tag.memberId === owner?.id)
    .sort((a, b) => tagKinds.indexOf(a.kind) - tagKinds.indexOf(b.kind));
  return (
    <section aria-labelledby="in-use" className="flex flex-col gap-3">
      <SectionHeading id="in-use" title={t('inUse')} hint={t('inUseHint')} />
      <div className="card flex flex-col gap-2 p-4 sm:p-5">
        <Field label={t('whose')}>
          <Select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
            <option value="" />
            {owners.map((m) => (
              <option key={m.id} value={m.id}>
                {m.displayName}
              </option>
            ))}
          </Select>
        </Field>
        {owner ? (
          <ul className="flex flex-col divide-y divide-border/60">
            {rows.map((tag) => (
              <li key={tag.id} className="flex min-h-14 items-center gap-3 py-1">
                <span className="min-w-0 flex-1 font-semibold text-text">
                  {t(`one.${tag.kind}`)}
                </span>
                <a
                  href={`/t/${tag.token}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('see', { kind: t(`one.${tag.kind}`) })}
                  title={t('see', { kind: t(`one.${tag.kind}`) })}
                  className="inline-flex size-11 items-center justify-center rounded-pill text-text hover:bg-text/8"
                >
                  <ExternalLink aria-hidden className="size-5" />
                </a>
                <Button
                  variant="secondary"
                  onClick={() => {
                    end.reset();
                    setEnding(tag);
                  }}
                  aria-label={t('lostFor', { kind: t(`one.${tag.kind}`) })}
                >
                  {t('lost')}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {ending ? (
        <Dialog
          open
          onOpenChange={(open) => !open && setEnding(null)}
          title={t('endTitle')}
          description={t('endBody', { name: owner?.displayName ?? '' })}
          closeLabel={tc('close')}
          footer={
            <>
              <Button variant="ghost" onClick={() => setEnding(null)}>
                {tc('cancel')}
              </Button>
              <Button
                variant="danger"
                disabled={end.isPending}
                onClick={() =>
                  end.mutate({ tagId: ending.id }, { onSuccess: () => setEnding(null) })
                }
              >
                {t('end')}
              </Button>
            </>
          }
        >
          {end.error ? (
            <Notice tone="danger">{te(errorKey(end.error) as 'errors.GENERIC')}</Notice>
          ) : null}
        </Dialog>
      ) : null}
    </section>
  );
}
