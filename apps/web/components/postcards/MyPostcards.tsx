'use client';

import { Trash2 } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { pickText } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { PageHero } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { ModuleArt } from '@/components/art/ModuleArt';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { postcardsKey, useMyPostcards } from '@/lib/parse/companions';
import { useTimeline } from '@/lib/parse/timeline';

/**
 * The postcards a member sent from this trip (docs/plans/day-companions.md,
 * section 9): keep one so its link lasts, or delete it so the link stops.
 */
export function MyPostcardsScreen({ tripId }: { tripId: string }) {
  const t = useTranslations('postcards');
  const tr = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const { data: timeline } = useTimeline(tripId);
  const { data, isPending } = useMyPostcards(tripId);
  const keep = useCloud('keepPostcard', [postcardsKey]);
  const remove = useCloud('deletePostcard', [postcardsKey]);
  if (isPending) return <Skeleton className="h-64 rounded-card" />;
  const titleOf = (id: string) => {
    const a = timeline?.activities.find((x) => x.id === id);
    return a ? pickText(a.title, locale) : '';
  };
  const error = keep.error ?? remove.error;
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <PageHero art="camera" title={t('mine')} tagline={t('mineTagline')} />
      {error ? <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
      {!data?.length ? (
        <EmptyState
          illustration={<ModuleArt kind="camera" live />}
          title={t('none')}
          body={t('noneBody')}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {data.map((p) => (
            <li key={p.id} className="card flex flex-col gap-2 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-text-muted">
                {titleOf(p.activityId)} · {p.city}
              </p>
              <p dir="auto" className="text-text">
                {p.message}
              </p>
              <p className="text-sm text-text-muted">
                {p.kept
                  ? t('keptForever')
                  : t('until', {
                      date: format.dateTime(new Date(p.expiresAt), {
                        day: 'numeric',
                        month: 'long',
                      }),
                    })}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  disabled={keep.isPending}
                  onClick={() => keep.mutate({ postcardId: p.id, keep: !p.kept })}
                >
                  {p.kept ? t('unkeep') : t('keep')}
                </Button>
                <IconButton
                  label={t('delete')}
                  icon={<Trash2 aria-hidden className="size-4" />}
                  onClick={() => remove.mutate({ postcardId: p.id })}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
