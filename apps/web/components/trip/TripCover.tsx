'use client';

import { SecureImage } from '@/components/ui/SecureImage';

/**
 * The trip's cover photo, chosen by an organizer (usually the city or a
 * landmark), woven into the top of the page as in design/: it runs behind
 * the header and the start of the screen and melts into the sky below. A
 * soft veil of the page's own colour at the very top keeps the trip's name
 * readable whatever the photo shows. It drifts slightly as the page scrolls
 * (a scroll-driven animation, off under reduced motion).
 */
export function TripCover({ tripId, alt }: { tripId: string; alt: string }) {
  return (
    <div className="trip-cover relative h-[clamp(18rem,42vw,32rem)]">
      {/* Positioned here: SecureImage's own wrapper is always `relative`. */}
      <div className="trip-cover-image absolute inset-x-0 -top-6 -bottom-6">
        <SecureImage
          objectClass="Trip"
          objectId={tripId}
          variant="full"
          alt={alt}
          className="size-full"
        />
      </div>
      <div className="trip-cover-veil absolute inset-0" />
    </div>
  );
}
