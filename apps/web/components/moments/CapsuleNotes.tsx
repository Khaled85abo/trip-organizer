'use client';

import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { CapsuleView } from '@trip-organizer/shared';
import { Avatar } from '@/components/ui/Avatar';
import { IconButton } from '@/components/ui/IconButton';
import { SecureImage } from '@/components/ui/SecureImage';
import { Link } from '@/i18n/navigation';
import { useThreePhotos } from '@/lib/parse/sharedMoments';

/** The opened notes: the member's own first, then the group's. */
export function CapsuleNotes({
  capsule,
  limit,
  canRemove,
  onRemove,
}: {
  capsule: CapsuleView;
  /** The card in Old trips shows a few. */
  limit?: number;
  canRemove?: (note: { id: string }) => boolean;
  onRemove?: (noteId: string, name: string | null) => void;
}) {
  const t = useTranslations('capsule');
  const own = capsule.mine.find((n) => n.audience === 'me');
  const group = limit === undefined ? capsule.group : capsule.group.slice(0, limit);
  const removeButton = (id: string, name: string | null) =>
    onRemove && canRemove?.({ id }) ? (
      <IconButton
        label={name ? t('removeFrom', { name }) : t('takeBack')}
        icon={<Trash2 className="size-4" />}
        className="-me-2 -mt-2"
        onClick={() => onRemove(id, name)}
      />
    ) : null;
  return (
    <ul className="flex flex-col gap-3">
      {own?.text ? (
        <li className="rounded-card bg-primary-soft p-4">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-bold text-text-muted">{t('fromYourself')}</p>
            {removeButton(own.id, null)}
          </div>
          <p dir="auto" className="whitespace-pre-wrap break-words text-lg text-text">
            {own.text}
          </p>
        </li>
      ) : null}
      {group.map((n) => (
        <li key={n.id} className="flex gap-3 rounded-card bg-surface-sunken/70 p-4">
          <Avatar name={n.name} size="sm" decorative />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-text-muted">
              <bdi>{n.name}</bdi>
            </p>
            <p dir="auto" className="whitespace-pre-wrap break-words text-lg text-text">
              {n.text}
            </p>
          </div>
          {removeButton(n.id, n.name)}
        </li>
      ))}
    </ul>
  );
}

/** Three photos from across the trip, leading to all of them. Nothing when there are none. */
export function ThreePhotos({ tripId }: { tripId: string }) {
  const t = useTranslations('capsule');
  const { data } = useThreePhotos(tripId);
  if (!data?.length) return null;
  return (
    <Link
      href={`/trips/${tripId}/photos`}
      aria-label={t('photos')}
      className="grid grid-cols-3 gap-2 rounded-card focus-visible:outline-2 focus-visible:outline-focus"
    >
      {data.map((id) => (
        <SecureImage
          key={id}
          objectClass="Photo"
          objectId={id}
          variant="thumb"
          alt=""
          className="aspect-square rounded-control"
          imgClassName="size-full object-cover"
        />
      ))}
    </Link>
  );
}
