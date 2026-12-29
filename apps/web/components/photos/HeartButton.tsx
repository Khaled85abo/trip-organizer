'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cx } from '@/lib/cx';
import { cloud } from '@/lib/parse/cloud';
import { photosKey, type PhotoItem } from '@/lib/parse/media';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';

/**
 * A heart for a photo, one from each member: the trip book shows the photos
 * with the most (docs/plans/well-prepared.md, section 7). It fills at once;
 * if the server does not take it, the wall says so by asking again.
 */
export function HeartButton({
  photo,
  tripId,
  memberId,
  className,
}: {
  photo: PhotoItem;
  tripId: string;
  memberId: string;
  className?: string;
}) {
  const t = useTranslations('photos');
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const mine = photo.hearts.includes(memberId);
  const count = photo.hearts.length;
  const toggle = async () => {
    const key = photosKey(tripId);
    await queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData<PhotoItem[]>(key, (all) =>
      all?.map((p) =>
        p.id === photo.id
          ? {
              ...p,
              hearts: mine ? p.hearts.filter((id) => id !== memberId) : [...p.hearts, memberId],
            }
          : p,
      ),
    );
    await cloud('heartPhoto', { photoId: photo.id, on: !mine }, sessionToken).catch(() =>
      queryClient.invalidateQueries({ queryKey: key }),
    );
  };
  return (
    <button
      type="button"
      aria-pressed={mine}
      aria-label={t('heart', { count })}
      onClick={() => void toggle()}
      className={cx('group/heart inline-flex size-11 items-center justify-center', className)}
    >
      <span className="glass inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-pill px-2 text-xs font-bold tabular-nums text-text transition-transform group-active/heart:scale-90">
        <Heart
          aria-hidden
          className={cx('size-4', mine ? 'fill-[#e11d48] text-[#e11d48]' : 'text-text')}
        />
        {count ? <span aria-hidden>{count}</span> : null}
      </span>
    </button>
  );
}
