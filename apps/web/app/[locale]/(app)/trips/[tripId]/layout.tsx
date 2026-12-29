import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { auth } from '@/auth';
import { PhonesInSync } from '@/components/moments/PhonesInSync';
import { TripFrame } from '@/components/trip/TripFrame';
import { readAppearance } from '@/lib/appearance/server';
import { isObjectId } from '@/lib/ids';
import { getMyMembership, getTrip } from '@/lib/parse/server';

/** The signed-in member's trip around its screens (components/trip/TripFrame.tsx). */
export default async function TripLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  if (!isObjectId(tripId)) notFound();
  setRequestLocale(locale);
  const session = await auth();
  const token = session?.parseSessionToken;
  const trip = token ? await getTrip(tripId, token) : null;
  const membership =
    trip && token && session?.user?.id
      ? await getMyMembership(tripId, session.user.id, token)
      : null;
  const { mode, previewTheme } = await readAppearance();

  return (
    <TripFrame
      tripId={tripId}
      trip={trip}
      role={membership?.role ?? null}
      user={{
        name: session?.user?.name ?? session?.user?.email ?? '',
        email: session?.user?.email ?? null,
      }}
      mode={mode}
      previewTheme={previewTheme}
    >
      {children}
      {trip ? <PhonesInSync tripId={tripId} /> : null}
    </TripFrame>
  );
}
