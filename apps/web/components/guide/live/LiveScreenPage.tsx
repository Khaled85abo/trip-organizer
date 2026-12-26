import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { TripFrame } from '@/components/trip/TripFrame';
import { readAppearance } from '@/lib/appearance/server';
import { loadRecording, type LiveScreenId } from '@/lib/guide/live';
import { inLanguage } from '@/lib/guide/recording';
import { ReplayProvider } from './ReplayProvider';

/**
 * A live screen of the guide (docs/plans/guide-live-screens.md): the app's own
 * screen in the trip's own frame, in the reader's language and colour mode,
 * from a recording. Public, and only ever shown inside the guide's drawn
 * phone: it signs nobody in, reads no session and cannot be operated.
 */
export async function LiveScreenPage({
  id,
  locale,
  children,
}: {
  id: LiveScreenId;
  locale: string;
  children: (screen: { tripId: string }) => ReactNode;
}) {
  setRequestLocale(locale);
  const { at, path, me, trip, role, storage, answers } = inLanguage(
    await loadRecording(id),
    locale,
  );
  const { mode } = await readAppearance();
  return (
    <div inert className="guide-screen">
      <ReplayProvider replay={{ at, storage, answers }} userId={me.userId} path={path} mode={mode}>
        <TripFrame tripId={trip.objectId} trip={trip} role={role} user={me} mode={mode}>
          {children({ tripId: trip.objectId })}
        </TripFrame>
      </ReplayProvider>
    </div>
  );
}

/** Never in a search engine: the page is a part of the guide's, not a page to land on. */
export const liveScreenMetadata: Metadata = { robots: { index: false, follow: false } };
