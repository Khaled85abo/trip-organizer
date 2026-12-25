'use client';

import { useFormatter } from 'next-intl';
import type { ReactNode } from 'react';
import { isStepArt } from '@trip-organizer/shared';
import { InkStamp } from '@/components/passport/InkStamp';

/**
 * A painted postcard (docs/plans/day-companions.md, section 9): the city's
 * painted plate in the step's weather filling the card, a polaroid of the
 * member's photo in a corner, the message on paper, and the step's
 * illustration pressed as the stamp. The composer and the recipient's page
 * both draw it.
 */
export function PostcardCard({
  id,
  plate,
  photo,
  message,
  senderName,
  city,
  place,
  date,
  art,
}: {
  id: string;
  plate: string | null;
  photo: ReactNode;
  message: string;
  senderName: string;
  city: string;
  place: string | null;
  date: string;
  art: string;
}) {
  const format = useFormatter();
  const day = format.dateTime(new Date(`${date}T12:00:00Z`), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return (
    <figure className="relative mx-auto aspect-[3/4] w-full max-w-sm overflow-hidden rounded-[1.75rem] bg-primary-soft shadow-raised ring-1 ring-border">
      {plate ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={plate} alt="" className="absolute inset-0 size-full object-cover object-top" />
      ) : (
        <div
          aria-hidden
          className="absolute inset-0 bg-[linear-gradient(170deg,var(--color-primary-soft),var(--color-surface))]"
        />
      )}
      <div className="absolute end-3 top-3 w-24 drop-shadow">
        <InkStamp id={id} art={isStepArt(art) ? art : 'sparkles'} date={day} place={place} />
      </div>
      {photo ? (
        <div className="absolute start-4 top-16 w-28 -rotate-6 rounded-sm bg-[#fff] p-1.5 pb-5 shadow-raised">
          {photo}
        </div>
      ) : null}
      <figcaption className="absolute inset-x-3 bottom-3 flex flex-col gap-1.5 rounded-2xl bg-[rgb(255_255_255/0.92)] p-4 text-[#1d1d1f] shadow-card backdrop-blur-sm">
        <p className="text-xs font-bold uppercase tracking-wider text-[#5f5f66]">{city}</p>
        <p dir="auto" className="whitespace-pre-line font-display text-xl leading-snug">
          {message}
        </p>
        <p className="text-sm text-[#5f5f66]">— {senderName}</p>
      </figcaption>
    </figure>
  );
}
