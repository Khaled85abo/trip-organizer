'use client';

import { SecureImage } from '@/components/ui/SecureImage';

/**
 * The trip's cover photo across the top of the screen, in place of the
 * theme's scenery (docs/05-design-system.md#per-trip-personalization). It
 * fades into the page; text over it sits on frosted glass, so contrast never
 * depends on what is in the photo. It drifts slightly as the page scrolls
 * (a scroll-driven animation, off under reduced motion).
 */
export function TripCover({ tripId, alt }: { tripId: string; alt: string }) {
  return (
    <div className="trip-cover absolute inset-0 [mask-image:linear-gradient(to_bottom,#000_55%,transparent)]">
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
