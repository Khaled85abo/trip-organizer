import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import type { ThemeId } from '@trip-organizer/shared';
import { AppMark } from '@/components/art/AppMark';
import { Scenery } from '@/components/art/Scenery';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { ConnectionNotice } from '@/components/pwa/ConnectionNotice';
import { Avatar } from '@/components/ui/Avatar';
import { Link } from '@/i18n/navigation';
import { endSession } from '@/lib/auth/actions';
import { cx } from '@/lib/cx';
import { isDev } from '@/lib/env';
import { BottomNav, type NavContext } from './BottomNav';

/**
 * The signed-in frame, after design/: the theme's sky behind everything, its
 * scenery across the top, the screen's own header, and a floating tab bar.
 */
export async function AppShell({
  userName,
  userEmail = null,
  previewTheme,
  nav,
  themeId,
  header,
  backdrop,
  scenery = true,
  children,
}: {
  userName: string;
  userEmail?: string | null;
  previewTheme: ThemeId | null;
  nav: NavContext;
  /** Whose scenery to draw across the top. */
  themeId: ThemeId;
  /** The screen's header. Defaults to the app's own (mark, name, bell, avatar). */
  header?: ReactNode;
  /** Replaces the scenery, e.g. with the trip's cover photo; sizes itself. */
  backdrop?: ReactNode;
  /** Draw the theme's scenery when there is no backdrop. Trips without a cover show only the sky. */
  scenery?: boolean;
  children: ReactNode;
}) {
  const t = await getTranslations();
  const locale = await getLocale();
  return (
    <div className="relative flex min-h-dvh flex-col">
      <div aria-hidden className="app-backdrop" />
      <a
        href="#main"
        className="sr-only z-50 rounded-pill bg-primary px-4 py-2 text-on-primary focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        {t('nav.skipToContent')}
      </a>
      {backdrop || scenery ? (
        <div
          aria-hidden
          className={cx(
            'no-print pointer-events-none absolute inset-x-0 top-0 -z-10 overflow-hidden',
            !backdrop && 'h-56 sm:h-80',
          )}
        >
          {backdrop ?? <Scenery themeId={themeId} className="absolute inset-0 size-full" />}
        </div>
      ) : null}
      <header className="mx-auto w-full max-w-5xl px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:pt-6">
        {header ?? (
          <div className="flex items-center gap-3">
            <Link href="/trips" className="flex min-h-11 items-center gap-2.5 rounded-control">
              <AppMark className="size-11 drop-shadow-sm" />
              <span className="font-display text-lg font-extrabold tracking-tight text-text">
                {t('app.name')}
              </span>
            </Link>
            <div className="ms-auto flex items-center gap-2">
              <NotificationBell />
              <span className="sr-only">{t('nav.signedInAs', { name: userName })}</span>
              <Link
                href="/profile"
                aria-label={t('nav.profile')}
                title={t('nav.profile')}
                className="rounded-pill"
              >
                <Avatar
                  name={userName}
                  size="sm"
                  decorative
                  className="ring-2 ring-surface-raised"
                />
              </Link>
            </div>
          </div>
        )}
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl flex-1 px-4 pb-36 pt-4 outline-none sm:pt-6"
      >
        {children}
      </main>
      <ConnectionNotice />
      <BottomNav
        nav={nav}
        user={{ name: userName, email: userEmail }}
        signOut={endSession.bind(null, locale)}
        previewTheme={previewTheme}
        showThemePreview={isDev}
      />
    </div>
  );
}
