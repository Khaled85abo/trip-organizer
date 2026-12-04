'use client';

import { SecureImage } from '@/components/ui/SecureImage';

/**
 * The trip's cover photo as a strip above the header
 * (docs/05-design-system.md#per-trip-personalization). Text never sits on the
 * photo, so contrast cannot depend on what is in it. The photo drifts slightly
 * as the page scrolls (a scroll-driven animation, off under reduced motion).
 */
export function TripCover({ tripId, alt }: { tripId: string; alt: string }) {
  return (
    <div className="trip-cover relative h-28 overflow-hidden rounded-t-card sm:h-40">
      <SecureImage
        objectClass="Trip"
        objectId={tripId}
        variant="full"
        alt={alt}
        className="trip-cover-image absolute inset-x-0 -top-6 -bottom-6"
      />
    </div>
  );
}
