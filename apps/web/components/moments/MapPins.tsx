'use client';

import { Heart, Navigation, Trash2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { SecureImage } from '@/components/ui/SecureImage';
import { cx } from '@/lib/cx';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { directionsUrl } from '@/lib/parse/help';
import { pinsKey, type MapPinItem } from '@/lib/parse/sharedMoments';
import type { Timeline } from '@/lib/parse/timeline';

/** A place a member put on the map (docs/plans/shared-moments.md, section 3): a small glossy heart. */
export function HeartPin({
  label,
  selected = false,
  onSelect,
}: {
  label: string;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const heart = (
    <span
      aria-hidden
      className={cx(
        'grid size-8 place-items-center rounded-pill bg-linear-to-b from-[#FB7185] to-[#E11D48] text-[#FFFFFF] shadow-card ring-2 ring-surface-raised transition-transform duration-200 motion-reduce:transition-none',
        selected ? 'scale-125' : 'group-hover:scale-110',
      )}
    >
      <Heart className="size-4 fill-current" />
    </span>
  );
  if (!onSelect) return heart;
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onSelect}
      // A finger's 44 px around a small heart.
      className="group grid size-11 place-items-center rounded-pill outline-none focus-visible:outline-2 focus-visible:outline-focus"
    >
      {heart}
    </button>
  );
}

/** A place in full: the photo, what is good there, who says so, and the way. */
export function PinSheet({
  timeline,
  pin,
  onClose,
}: {
  timeline: Timeline;
  pin: MapPinItem;
  onClose: () => void;
}) {
  const t = useTranslations('ourMap');
  const tr = useTranslations();
  const format = useFormatter();
  const remove = useCloud('deleteMapPin', [pinsKey(timeline.trip.id)]);
  const name = timeline.roster.find((m) => m.id === pin.memberId)?.displayName;
  const canRemove =
    timeline.trip.status !== 'archived' &&
    (timeline.me.isOrganizer || pin.memberId === timeline.me.memberId);
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={<bdi>{pin.text}</bdi>}
      closeLabel={tr('common.close')}
      footer={
        <>
          {canRemove ? (
            <Button
              variant="ghost"
              className="me-auto text-danger"
              disabled={remove.isPending}
              onClick={() => remove.mutate({ pinId: pin.id }, { onSuccess: onClose })}
            >
              <Trash2 aria-hidden className="size-4" />
              {t('remove')}
            </Button>
          ) : null}
          <Button asChild>
            <a href={directionsUrl(pin.geo)} target="_blank" rel="noreferrer">
              <Navigation aria-hidden className="size-4" />
              {t('way')}
            </a>
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {pin.photoId ? (
          <SecureImage
            objectClass="Photo"
            objectId={pin.photoId}
            variant="full"
            alt={t('photoOf', { place: pin.text })}
            className="h-64 w-full rounded-card"
          />
        ) : null}
        <p className="text-text-muted">
          {name ? <bdi>{name}</bdi> : null}
          {name ? ' · ' : null}
          {format.dateTime(new Date(pin.createdAt), {
            day: 'numeric',
            month: 'long',
            timeZone: timeline.trip.timeZone,
          })}
        </p>
        {remove.error ? (
          <Notice tone="danger">{tr(errorKey(remove.error) as 'errors.GENERIC')}</Notice>
        ) : null}
      </div>
    </Dialog>
  );
}
