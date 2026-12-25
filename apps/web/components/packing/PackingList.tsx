'use client';

import { Check, Plus, Trash2 } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo, useState, type FormEvent } from 'react';
import { pickText, utcToZonedDate } from '@trip-organizer/shared';
import { PackingItemLabel } from '@/components/day/PackingItemLabel';
import { ProgressRing } from '@/components/todo/ProgressRing';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { cx } from '@/lib/cx';
import { useDayData } from '@/lib/day/useDayData';
import type { PackingGroup, PackingItem } from '@/lib/packing/rules';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { packingItemsKey, usePackingItems, type SharedPackingItem } from '@/lib/parse/companions';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { usePackingTicks } from '@/lib/packing/ticks';

/**
 * The packing list that knows the trip (docs/plans/day-companions.md,
 * section 5): worked out on the phone from the member's steps, their weather,
 * the facilities, the member's own needs and the destination, with the
 * group's shared items that each member can claim. Ticks stay on this phone.
 */
export function PackingScreen({ tripId }: { tripId: string }) {
  const t = useTranslations('packing');
  const { data, isPending } = useTimeline(tripId);
  if (isPending) return <Skeleton className="h-96 rounded-card" />;
  if (!data) return <EmptyState title={t('loadError')} />;
  return <PackingList timeline={data} />;
}

function PackingList({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('packing');
  const locale = useLocale();
  const format = useFormatter();
  const { packing: all, now } = useDayData(timeline);
  // Items whose steps are all behind the member are done with; whole-trip items stay.
  const today = utcToZonedDate(now, timeline.trip.timeZone);
  const packing = useMemo(
    () => all.filter((i) => !i.days.length || i.days.at(-1)! >= today),
    [all, today],
  );
  const { ticked, toggle } = usePackingTicks(timeline.me.userId, timeline.trip.id);
  const titleOf = new Map(timeline.activities.map((a) => [a.id, pickText(a.title, locale)]));
  const groups: PackingGroup[] = ['steps', 'weather', 'needs', 'destination'];
  const done = packing.filter((i) => ticked.has(i.id)).length;

  const reasonLine = (item: PackingItem) => {
    const steps = item.reasons
      .map((r) => (r.activityId ? titleOf.get(r.activityId) : null))
      .filter((x): x is string => Boolean(x));
    const unique = [...new Set(steps)];
    const when = item.days[0]
      ? format.dateTime(new Date(`${item.days[0]}T12:00:00Z`), {
          weekday: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        })
      : null;
    if (unique.length) {
      const names =
        unique.length > 2
          ? t('andMore', { first: unique[0]!, count: unique.length - 1 })
          : unique.join(', ');
      return when ? `${names} · ${when}` : names;
    }
    return t(`why.${item.reasons[0]?.kind ?? 'destination'}`);
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <PageHero
        art="shopping"
        title={t('title')}
        tagline={t('tagline')}
        actions={
          <ProgressRing
            done={done}
            total={packing.length}
            label={t('progress', { done, total: packing.length })}
          />
        }
      />
      {groups.map((group) => {
        const items = packing.filter((i) => i.group === group);
        if (!items.length) return null;
        return (
          <section key={group} aria-labelledby={`packing-${group}`} className="flex flex-col gap-2">
            <SectionHeading
              id={`packing-${group}`}
              title={t(`groups.${group}`)}
              hint={group === 'needs' ? t('needsHint') : undefined}
            />
            <ul className="card flex flex-col divide-y divide-border/70 px-2">
              {items.map((item) => {
                const on = ticked.has(item.id);
                return (
                  <li key={item.id}>
                    <label className="flex min-h-14 cursor-pointer items-center gap-3 px-2 py-2">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => toggle(item.id)}
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden
                        className={cx(
                          'grid size-7 shrink-0 place-items-center rounded-full ring-2 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2',
                          on ? 'bg-success text-on-success ring-success' : 'ring-border-strong',
                        )}
                      >
                        {on ? <Check className="size-4" /> : null}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span
                          className={cx(
                            'font-semibold text-text',
                            on && 'text-text-muted line-through',
                          )}
                        >
                          <PackingItemLabel item={item} />
                        </span>
                        <span className="truncate text-sm text-text-muted">{reasonLine(item)}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <SharedItems timeline={timeline} />
      <p className="text-sm text-text-muted">{t('privacy')}</p>
    </div>
  );
}

function SharedItems({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('packing');
  const tr = useTranslations();
  const tripId = timeline.trip.id;
  const { data: items } = usePackingItems(tripId);
  const invalidate = [packingItemsKey(tripId)];
  const save = useCloud('savePackingItem', invalidate);
  const remove = useCloud('deletePackingItem', invalidate);
  const claim = useCloud('claimPackingItem', invalidate);
  const [title, setTitle] = useState('');
  const organizer = timeline.me.isOrganizer;
  const error = save.error ?? remove.error ?? claim.error;
  if (!organizer && !items?.length) return null;

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    save.mutate({ tripId, title: title.trim() }, { onSuccess: () => setTitle('') });
  };
  const holder = (item: SharedPackingItem) =>
    item.claimedBy === timeline.me.memberId
      ? t('youBring')
      : item.claimedBy
        ? t('bringsIt', { name: item.claimedName ?? '—' })
        : t('nobodyYet');

  return (
    <section aria-labelledby="packing-shared" className="flex flex-col gap-2">
      <SectionHeading id="packing-shared" title={t('groups.shared')} hint={t('sharedHint')} />
      {items?.length ? (
        <ul className="card flex flex-col divide-y divide-border/70 px-4">
          {items.map((item) => {
            const mine = item.claimedBy === timeline.me.memberId;
            return (
              <li key={item.id} className="flex min-h-16 items-center gap-3 py-2">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span dir="auto" className="font-semibold text-text">
                    {item.title}
                  </span>
                  <span className="text-sm text-text-muted">{holder(item)}</span>
                </span>
                {!item.claimedBy || mine ? (
                  <Button
                    variant={mine ? 'ghost' : 'secondary'}
                    disabled={claim.isPending}
                    onClick={() => claim.mutate({ itemId: item.id, claim: !mine })}
                  >
                    {mine ? t('giveBack') : t('illBring')}
                  </Button>
                ) : null}
                {organizer ? (
                  <IconButton
                    label={t('remove', { item: item.title })}
                    icon={<Trash2 aria-hidden className="size-4" />}
                    onClick={() => remove.mutate({ itemId: item.id })}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {organizer ? (
        <form onSubmit={add} className="flex gap-2">
          <label className="sr-only" htmlFor="packing-new">
            {t('addLabel')}
          </label>
          <input
            id="packing-new"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            placeholder={t('addPlaceholder')}
            dir="auto"
            className="min-h-11 flex-1 rounded-control bg-surface-raised px-4 ring-1 ring-inset ring-border"
          />
          <Button type="submit" disabled={save.isPending || !title.trim()}>
            <Plus aria-hidden className="size-4" />
            {t('add')}
          </Button>
        </form>
      ) : null}
      {error ? <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
    </section>
  );
}
