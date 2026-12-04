import { Compass, LogOut, UserRound } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import type { ThemeId } from '@trip-organizer/shared';
import { Avatar } from '@/components/ui/Avatar';
import { IconButton } from '@/components/ui/IconButton';
import { Link } from '@/i18n/navigation';
import { signOutEverywhere } from '@/lib/auth/actions';
import { isDev } from '@/lib/env';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { PreferencesMenu } from './PreferencesMenu';

/** The signed-in frame: skip link, brand, preferences, account, and the page. */
export async function AppShell({
  userName,
  previewTheme,
  children,
}: {
  userName: string;
  previewTheme: ThemeId | null;
  children: ReactNode;
}) {
  const t = await getTranslations();
  const locale = await getLocale();
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-control bg-primary px-4 py-2 text-on-primary focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        {t('nav.skipToContent')}
      </a>
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-1 px-2 sm:gap-3 sm:px-4">
          <Link
            href="/trips"
            className="flex min-h-11 items-center gap-2 rounded-control font-display text-lg text-text"
          >
            <Compass aria-hidden className="size-6 shrink-0 text-primary" />
            <span className="sr-only sm:not-sr-only">{t('app.name')}</span>
          </Link>
          <div className="ms-auto flex items-center gap-1">
            <NotificationBell />
            <PreferencesMenu previewTheme={previewTheme} showThemePreview={isDev} />
            <Link
              href="/profile"
              aria-label={t('nav.profile')}
              title={t('nav.profile')}
              className="inline-flex size-11 items-center justify-center rounded-pill text-text hover:bg-text/8"
            >
              <UserRound aria-hidden className="size-5" />
            </Link>
            <span className="sr-only">{t('nav.signedInAs', { name: userName })}</span>
            <Avatar name={userName} size="sm" decorative className="mx-1" />
            <form action={signOutEverywhere.bind(null, locale)}>
              <IconButton
                type="submit"
                label={t('nav.signOut')}
                icon={<LogOut className="size-5" />}
                mirrorInRtl
              />
            </form>
          </div>
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-4 outline-none sm:py-8"
      >
        {children}
      </main>
    </div>
  );
}
