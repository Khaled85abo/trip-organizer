import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import type { ModePreference } from '@trip-organizer/shared';
import { HomeShell } from '@/components/layout/HomeShell';
import { TripFrame } from '@/components/trip/TripFrame';
import groups from '@/content/guide-screens/messages.json';
import { isLiveScreen, screens, type View } from '@/content/guide-screens/screens';
import { readAppearance } from '@/lib/appearance/server';
import { loadRecording } from '@/lib/guide/live';
import { fillPath, guideId, wordIn } from '@/lib/guide/recording';
import { sceneIn } from '@/lib/guide/scene';
import { ReplayProvider } from './ReplayProvider';

/** What a view renders with: the parameters the app's own page would get, and the recording's. */
export interface LiveProps {
  params: Promise<{ locale: string; tripId: string; activityId: string }>;
  locale: string;
  mode: ModePreference;
  planner: 'list' | 'path';
  /** What the page read on the server, as recorded. */
  props: unknown;
}

/**
 * The page of a live screen of the guide (docs/plans/guide-live-screens.md):
 * the app's own page in the app's own frame, in the reader's language and
 * colour mode, from a recording. Public, and only ever shown inside the
 * guide's drawn phone: it signs nobody in, reads no session and cannot be
 * operated. One page file per view keeps each frame's code to what it shows.
 */
export function liveScreen(view: View, render: (props: LiveProps) => ReactNode) {
  return async function LiveScreenPage({
    params,
  }: {
    params: Promise<{ locale: string; id: string }>;
  }) {
    const { locale, id } = await params;
    if (!isLiveScreen(id) || screens[id].view !== view) notFound();
    setRequestLocale(locale);
    const screen = screens[id];
    const { me, trip, role, props, answers } = await loadRecording(id, locale);
    const { mode } = await readAppearance();
    const t = await getTranslations();
    const scene = sceneIn(screen, {
      // Keys are checked by scripts/check-guide.mjs, not by the type system.
      message: t as unknown as (key: string, values?: Record<string, string | number>) => string,
      word: (key) => wordIn(key, locale),
    });
    // The groups of words this view uses, not the whole app's (npm run guide:messages).
    const messages = Object.fromEntries(
      Object.entries(await getMessages()).filter(([group]) => groups[view].includes(group)),
    );
    const path = fillPath(screen.path, guideId).split('?')[0]!;
    const content = render({
      params: Promise.resolve({
        locale,
        tripId: guideId('trip'),
        activityId: path.split('/activity/')[1] ?? '',
      }),
      locale,
      mode,
      planner: screen.planner ?? 'path',
      props,
    });
    return (
      <div inert className="guide-screen">
        <NextIntlClientProvider messages={messages}>
          <ReplayProvider
            replay={{ at: screen.at, answers, phone: screen.phone }}
            device={{ place: screen.place ?? null, facing: screen.facing ?? null }}
            scene={scene}
            userId={me?.userId ?? ''}
            path={path}
            mode={mode}
          >
            {!me ? (
              content
            ) : trip ? (
              <TripFrame tripId={trip.objectId} trip={trip} role={role} user={me} mode={mode}>
                {content}
              </TripFrame>
            ) : (
              <HomeShell user={me} mode={mode}>
                {content}
              </HomeShell>
            )}
          </ReplayProvider>
        </NextIntlClientProvider>
      </div>
    );
  };
}

/** Never in a search engine: the page is a part of the guide's, not a page to land on. */
export const liveScreenMetadata: Metadata = { robots: { index: false, follow: false } };
